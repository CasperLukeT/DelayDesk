"""Replay a support team's morning checks before orders become overdue."""

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score
from xgboost import XGBClassifier, XGBRegressor

from benchmark import candidates
from build import alias
from data import REPLAY_END, REPLAY_START, make_features, past_transit

LIMITS = (5, 10, 20, 30, 50)
EXAMPLE = "7AE102BF"
START = pd.Timestamp(REPLAY_START)
STOP = pd.Timestamp(REPLAY_END) + pd.Timedelta(days=1)
TREES = dict(learning_rate=.07, max_depth=5, min_child_weight=25, n_jobs=4,
             random_state=27, subsample=.9)


def travel_features(pool: pd.DataFrame) -> pd.DataFrame:
    features = make_features(pool).drop(columns=["window_days", "route_slack"])
    areas = pool.assign(region=pool.buyer_zip // 100)
    features["region_trip"] = past_transit(areas, "region", 10)
    features["origin_trip"] = past_transit(pool, "origin", 12)
    features["hour"] = pool.approved.dt.hour
    features["unit_cost"] = pool.freight / pool.units
    features["same_area"] = (pool.seller_zip // 100 == areas.region).astype(int)
    return features


def approval_comparison(pool, features, train, test):
    """Measure two alternatives to the original score, still at approval."""
    duration = (pool.delivered - pool.approved).dt.total_seconds() / 86_400
    model = XGBRegressor(n_estimators=150, **TREES)
    model.fit(features[train], np.log(duration[train] + .5))

    items = pool[test & pool.excluded.isna()].copy()
    inputs = features.loc[items.index]
    remaining = (items.promised + pd.Timedelta(days=1) - items.approved).dt.total_seconds() / 86_400
    items["travel"] = np.exp(model.predict(inputs).astype(float)) / (remaining + .5)
    items["route"] = inputs.route_duration / remaining
    items["late"] = items.delivered.dt.normalize().gt(items.promised)
    scores = {}
    for key in ["travel", "route"]:
        picks = items.sort_values([key, "code"], ascending=[False, True]).groupby("day").head(20)
        scores[key] = int(picks.late.sum())
    return scores


def snapshots(pool: pd.DataFrame, travel: pd.DataFrame) -> tuple[pd.Series, pd.DataFrame]:
    """One row per open order at 09:00, ending before its promised date."""
    first = pool.day + pd.Timedelta(hours=9)
    first += pd.to_timedelta((first <= pool.approved).astype(int), unit="D")
    receipt = pool.delivered.where(pool.delivered.ge(pool.approved))
    end = pool.promised.where(receipt.isna() | (pool.promised < receipt), receipt)
    count = np.ceil((end - first).dt.total_seconds() / 86_400).clip(lower=0).astype(int)
    index = np.repeat(pool.index, count)
    offset = np.arange(len(index)) - np.repeat((count.cumsum() - count).to_numpy(), count)
    at = first.loc[index] + pd.to_timedelta(offset, unit="D")

    batch = pool.loc[index, ["approved", "pickup", "promised", "days"]]
    pickup = batch.pickup.where((batch.pickup < at) & (batch.pickup >= batch.approved))
    features = travel.loc[index].copy()
    features["due"] = (batch.promised - at.dt.normalize()).dt.days
    features["age"] = (at - batch.approved).dt.total_seconds() / 86_400
    features["on_road"] = (at - pickup).dt.total_seconds() / 86_400
    features["waiting"] = pickup.isna().astype(int)
    features["dispatch"] = (pickup - batch.approved).dt.total_seconds() / 86_400
    features["today"] = at.dt.weekday
    features["window"] = batch.days
    features["time_ratio"] = features.route_duration / (features.due + 1)
    features["time_over"] = features.age / features.route_duration
    if features.due.min() < 1 or features.age.min() <= 0 or features.on_road.min() < 0:
        raise ValueError("A morning used a future event or a due date that had already started")
    return at, features


def score_mornings(pool, at, features, train, test, stop):
    fit = train.loc[features.index].to_numpy()
    evaluate = test.loc[features.index].to_numpy() & at.lt(stop).to_numpy()
    late = pool.delivered.dt.normalize().gt(pool.promised)
    model = XGBClassifier(n_estimators=140, **TREES)
    model.fit(features[fit], late.loc[features.index[fit]].astype(int))

    today = features[evaluate]
    batch = pool.loc[today.index, ["code", "destination", "approved", "promised", "delivered", "excluded"]].copy()
    batch["score"] = model.predict_proba(today)[:, 1]
    batch["due"] = today.due
    batch["waiting"] = today.waiting
    batch["at"] = at[evaluate]
    batch["delay"] = (batch.delivered.dt.normalize() - batch.promised).dt.days.where(batch.excluded.isna())
    return batch.reset_index(drop=True), int(fit.sum())


def queues(batch: pd.DataFrame, limits=LIMITS):
    """Each limit and rule has its own history. Never check the same parcel twice."""
    rules = {
        "deadline": (["due", "code"], [True, True]),
        "pickup": (["due", "waiting", "code"], [True, False, True]),
        "model": (["score", "code"], [False, True]),
    }
    for rule, (columns, ascending) in rules.items():
        ordered = batch.sort_values(columns, ascending=ascending)
        seen = {n: set() for n in limits}
        picks = {n: [] for n in limits}
        for _, group in ordered.groupby("at"):
            left = {n: n for n in limits}
            for i, code in group.code.items():
                for n in limits:
                    if code not in seen[n] and left[n]:
                        picks[n].append(i)
                        seen[n].add(code)
                        left[n] -= 1
                if not any(left.values()):
                    break
        for n in limits:
            yield n, rule, batch.loc[picks[n]]


def summary(picks):
    late = picks[picks.delay > 0]
    return {
        "checked": len(picks), "late": len(late), "unknown": int(picks.delay.isna().sum()),
        "medianNotice": float(late.due.median()), "threeDays": int((late.due >= 3).sum()),
        "july": int(late["at"].dt.month.eq(7).sum()),
    }


def earlier_periods(pool, at, features):
    results = {}
    for month in (1, 3, 5):
        start = pd.Timestamp(2018, month, 1)
        stop = start + pd.DateOffset(months=2)
        train = ((pool.day < start - pd.DateOffset(months=1)) & (pool.promised < start)
                 & pool.delivered.ge(pool.approved) & (pool.delivered < start))
        test = (pool.day >= start) & (pool.day < stop)
        past, _ = score_mornings(pool, at, features, train, test, stop)
        closed = past[past.delay.notna()]
        results[str(start.date())] = {rule: summary(picks) for _, rule, picks in queues(closed, (20,))}
    return results


def report(rows: pd.DataFrame) -> dict:
    pool = candidates(rows)
    observed = pool.delivered.ge(pool.approved) & pool.delivered.lt(START)
    train = (pool.day < START - pd.DateOffset(months=1)) & observed
    test = pool.day.between(REPLAY_START, REPLAY_END)
    pool["code"] = pool.order_id.map(lambda key: alias(key, 8))
    if not pool.loc[pool.day.between("2018-01-01", REPLAY_END), "code"].is_unique:
        raise ValueError("Two replay orders share a display code")

    travel = travel_features(pool)
    approval = approval_comparison(pool, travel, train, test)
    at, features = snapshots(pool, travel)
    batch, training_size = score_mornings(pool, at, features, train & (pool.promised < START), test, STOP)
    completed = batch[batch.delay.notna()]
    labels = completed.delay.gt(0)
    cohort = pool[test & pool.excluded.isna()]
    late = cohort.delivered.dt.normalize().gt(cohort.promised)
    details = {
        "orders": len(cohort), "eligible": completed.code.nunique(), "late": int(late.sum()),
        "days": completed["at"].nunique(), "trainingRows": training_size, "snapshots": len(completed),
        "auc": round(float(roc_auc_score(labels, completed.score)), 4),
        "ap": round(float(average_precision_score(labels, completed.score)), 4),
        "approval": approval, "earlier": earlier_periods(pool, at, features),
        "limits": {str(n): {} for n in LIMITS},
    }
    files = {"mornings.json": details}
    for size, name, picks in queues(batch):
        details["limits"][str(size)].setdefault("wider", {})[name] = summary(picks)

    for size, name, picks in queues(completed):
        if not picks.code.is_unique or picks.groupby("at").size().max() > size:
            raise ValueError(f"{name} exceeded its review budget")
        stats = summary(picks)
        example = picks[picks.code == EXAMPLE]
        if len(example):
            row = example.iloc[0]
            stats["exampleDay"] = str(row["at"].date())
            if name == "model":
                details["example"] = {
                    "id": EXAMPLE, "approved": str(row.approved.date()), "due": str(row.promised.date()),
                    "arrived": str(row.delivered.date()), "delay": int(row.delay),
                }
                stats["waiting"] = bool(row.waiting)
        details["limits"][str(size)][name] = stats
        days = files.setdefault(f"mornings/{size}.json", {})
        for instant, group in picks.groupby("at"):
            date = str(instant.date())
            days.setdefault(date, {})[name] = [
                {"id": r.code, "to": r.destination, "dueIn": r.due, "waiting": bool(r.waiting), "delay": int(r.delay)}
                for r in group.itertuples()
            ]
    for n, result in details["limits"].items():
        if len({result[rule]["checked"] for rule in ("deadline", "model", "pickup")}) != 1:
            raise ValueError(f"Different workloads at {n} reviews per day")
    return files
