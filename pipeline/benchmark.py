"""Compare dispatch rules on the published replay and a wider approval pool."""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from build import PUBLIC, alias
from data import REPLAY_END, REPLAY_START, make_features, read_source
from model import fit_tree, split_masks

CAPACITIES = np.arange(1, 51)
REFERENCE = ["window_days", "route_duration", "seller_duration"]
MODELS = ["planner", "refit", "logistic"]
BANDS = [0, .05, .10, .15, 1.01]


def candidates(rows: pd.DataFrame) -> pd.DataFrame:
    """Eligibility at approval must not depend on a future status or receipt."""
    eligible = (
        rows.sellers.eq(1) & rows.origin.notna() & rows.destination.notna()
        & rows.approved.ge(rows.purchased) & rows.promised.ge(rows.day)
    )
    if (rows.excluded.isna() & ~eligible).any():
        raise ValueError("The approval pool lost an order from the original replay")
    pool = rows.loc[eligible].reset_index(drop=True)
    pool["days"] = (pool.promised - pool.day).dt.days
    return pool


def cutoff_counts(pool: pd.DataFrame) -> dict:
    windows = {}
    original_masks = split_masks(pool)
    observed_masks = split_masks(pool, observed_only=True)
    for key, mask, observed in zip(["train", "calibration"], original_masks, observed_masks):
        original = mask & pool.excluded.isna()
        windows[key] = {
            "original": int(original.sum()), "observed": int(observed.sum()),
            "pending": int((original & ~observed).sum()), "added": int((observed & ~original).sum()),
        }
    return windows


def reference_model(features: pd.DataFrame, late: pd.Series, train: pd.Series,
                    calibration: pd.Series, replay: pd.Series) -> tuple[np.ndarray, dict]:
    """Fit a score in days and calibrate it on the same receipts as the refit."""
    inputs = features[REFERENCE]
    medians = inputs[train].median()
    inputs = inputs.fillna(medians)
    model = LogisticRegression().fit(inputs[train], late[train])
    margins = model.decision_function(inputs).reshape(-1, 1)
    scale = LogisticRegression().fit(margins[calibration], late[calibration])
    slope = scale.coef_[0, 0]
    formula = {
        "medians": medians.round(6).to_dict(),
        "intercept": round(float(scale.intercept_[0] + slope * model.intercept_[0]), 6),
        "coefficients": dict(zip(REFERENCE, (slope * model.coef_[0]).round(6).tolist())),
    }
    return scale.predict_proba(margins[replay])[:, 1].round(6), formula


def score_window(pool: pd.DataFrame, features: pd.DataFrame, start: str, end: str) -> tuple[pd.DataFrame, dict]:
    train, calibration = split_masks(pool, start, observed_only=True)
    holdout = pool.day.between(start, end)
    late = pool.delivered.dt.normalize().gt(pool.promised).astype(int)
    refit = fit_tree(features, late, train, calibration)
    logistic, formula = reference_model(features, late, train, calibration, holdout)
    sample = pool[holdout].copy()
    sample["code"] = sample.order_id.map(lambda order: alias(order, 8))
    sample["refit"] = refit.risk(features[holdout])
    sample["logistic"] = logistic
    return sample, formula


def attach_planner(pool: pd.DataFrame, replay: dict) -> pd.DataFrame:
    """Match the original scores only after selecting the new queues' inputs."""
    records = [
        (r["id"], date, r["days"], r["delay"] > 0, r["risk"])
        for date, batch in replay["days"].items() for r in batch
    ]
    snapshot = pd.DataFrame(records, columns=["code", "date", "window", "late", "planner"])
    scored = pool.merge(snapshot, on="code", how="left", validate="one_to_one")
    observed = scored[scored.excluded.isna()]
    if (len(observed) != len(records) or observed.planner.isna().any()
            or observed.day.dt.strftime("%Y-%m-%d").ne(observed.date).any()
            or observed.days.ne(observed.window).any()
            or observed.delivered.dt.normalize().gt(observed.promised).ne(observed.late).any()):
        raise ValueError("Original replay differs from the source orders")
    return scored


def calibration_table(late: pd.Series, risk: pd.Series) -> dict:
    groups = pd.cut(risk, BANDS, right=False)
    bands = []
    for interval, outcomes in late.groupby(groups, observed=False):
        scores = risk.loc[outcomes.index]
        bands.append({
            "from": interval.left, "orders": len(outcomes), "late": int(outcomes.sum()),
            "forecast": round(float(scores.sum()), 6),
        })
    return {
        "auc": round(float(roc_auc_score(late, risk)), 4),
        "ap": round(float(average_precision_score(late, risk)), 4),
        "brier": round(float(brier_score_loss(late, risk)), 5),
        "forecast": round(float(risk.sum()), 6), "bands": bands,
    }


def deadline_ties(ordered: pd.DataFrame, slots: np.ndarray) -> dict:
    """Vary only the block of equal deadlines straddling the last available slot."""
    days = ordered.days.to_numpy()
    running = np.r_[0, ordered.late.astype(int).cumsum()]
    boundary = days[slots - 1]
    left = days.searchsorted(boundary)
    right = days.searchsorted(boundary, side="right")
    taken, size = slots - left, right - left
    earlier = running[left]
    late = running[right] - earlier
    return {
        "ties": (slots < right).astype(int),
        "low": earlier + np.maximum(0, taken - (size - late)),
        "high": earlier + np.minimum(taken, late),
        "mean": earlier + taken * late / size,
    }


def ranked(day: pd.DataFrame, key: str) -> pd.DataFrame:
    column = "days" if key == "deadline" else key
    return day.sort_values([column, "code"], ascending=[key == "deadline", True])


def daily_results(day: pd.DataFrame) -> pd.DataFrame:
    completed = day[day.late.notna()]
    if completed.empty:
        raise ValueError("No matching replay orders for an approval day")
    slots = np.minimum(CAPACITIES, len(completed))
    wider = np.minimum(CAPACITIES, len(day))
    result = {
        "capacity": CAPACITIES, "slots": slots, "random": slots * completed.late.mean(),
        "widerSlots": wider,
    }
    for key in ["deadline", *MODELS]:
        ordered = ranked(day, key)
        known = ordered[ordered.late.notna()]
        result[key] = known.late.astype(int).cumsum().to_numpy()[slots - 1]
        if key == "deadline":
            result.update(deadline_ties(known, slots))
        if key != "planner":
            result[key + "Known"] = ordered.late.isin([True]).cumsum().to_numpy()[wider - 1]
            result[key + "Unknown"] = ordered.late.isna().cumsum().to_numpy()[wider - 1]
    return pd.DataFrame(result).set_index("capacity")


def period_results(pool: pd.DataFrame) -> dict:
    original = pool[pool.late.notna()]
    late = original.late.astype(int)
    totals = sum(daily_results(batch) for _, batch in pool.groupby("day"))
    return {
        "orders": len(original), "late": int(late.sum()), "approvals": len(pool),
        "days": int(pool.day.nunique()),
        "sameDay": int(original.delivered.dt.normalize().eq(original.day).sum()),
        "models": {key: calibration_table(late, original[key]) for key in MODELS},
        "queues": totals.round(6).reset_index().to_dict("records"),
    }


def earlier_months(pool: pd.DataFrame, features: pd.DataFrame) -> list[dict]:
    """Rerun the same calendar design for each month preceding July."""
    results = []
    for month in pd.period_range("2018-01", "2018-06", freq="M"):
        start, end = str(month.start_time.date()), str(month.end_time.date())
        sample, _ = score_window(pool, features, start, end)
        completed = sample[sample.excluded.isna()].copy()
        completed["late"] = completed.delivered.dt.normalize().gt(completed.promised)
        counts = completed.groupby("day").size().to_numpy()
        row = {
            "month": str(month), "orders": len(completed), "late": int(completed.late.sum()),
            "slots": np.minimum(counts[:, None], CAPACITIES).sum(axis=0).tolist(),
        }
        for key in ["deadline", "refit", "logistic"]:
            ordered = ranked(completed, key)
            position = ordered.groupby("day").cumcount()
            hits = np.bincount(position[ordered.late], minlength=len(CAPACITIES))
            row[key] = hits[:len(CAPACITIES)].cumsum().tolist()
        results.append(row)
    return results


def benchmark(archive: Path, replay: dict) -> dict:
    pool = candidates(read_source(archive))
    features = make_features(pool)
    sample, formula = score_window(pool, features, REPLAY_START, REPLAY_END)
    scored = attach_planner(sample, replay)
    periods = {
        "all": scored,
        "july": scored[scored.day.dt.month.eq(7)],
        "august": scored[scored.day.dt.month.eq(8)],
    }
    return {
        "windows": cutoff_counts(pool), "reference": formula, "earlier": earlier_months(pool, features),
        "periods": {name: period_results(rows) for name, rows in periods.items()},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Verified Olist ZIP used for the replay")
    parser.add_argument("--out", type=Path, default=PUBLIC / "benchmark.json")
    parser.add_argument("--check", action="store_true", help="Compare with the published report without replacing it")
    args = parser.parse_args()
    report = benchmark(args.archive, json.loads((PUBLIC / "replay.json").read_text(encoding="utf-8")))
    print("Receipt cutoffs", report["windows"])
    for name, period in report["periods"].items():
        print(name, period["orders"], "orders at up to 20 slots per day", period["queues"][19])
    result = json.dumps(report, allow_nan=False, separators=(",", ":")) + "\n"
    if args.check:
        if result != args.out.read_text(encoding="utf-8"):
            raise SystemExit("Rebuilt benchmark differs from the published results")
    else:
        args.out.write_text(result, encoding="utf-8", newline="\n")
