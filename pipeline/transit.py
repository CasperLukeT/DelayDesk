"""Estimate travel time at approval without any later scans or delivery status."""

import numpy as np
import pandas as pd
from xgboost import XGBRegressor

from data import REPLAY_END, REPLAY_START, candidates, make_features, past_transit, route_history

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


def dispatch_features(pool: pd.DataFrame, travel: pd.DataFrame) -> pd.DataFrame:
    slow, _ = route_history(pool, .85)
    return travel.assign(
        route_p85=slow, seller_p85=past_transit(pool, "seller_id", 5, .85),
        zip=pool.buyer_zip // 100, seller=pool.seller_zip // 100,
    )


def priority(pool, features, start, stop):
    """Fit on known receipts, then score every approval in [start, stop)."""
    train = ((pool.day < start - pd.DateOffset(months=1))
             & pool.delivered.ge(pool.approved) & (pool.delivered < start))
    test = (pool.day >= start) & (pool.day < stop)
    sample = pool[test]
    target = np.log((pool.loc[train, "delivered"] - pool.loc[train, "approved"]).dt.total_seconds() / 86_400 + .5)
    inputs, future = features[train], features[test]

    def predict(**kwargs):
        model = XGBRegressor(n_estimators=150, **TREES, **kwargs).fit(inputs, target)
        return np.maximum(.01, np.exp(model.predict(future).astype(float)) - .5)

    typical = predict()
    slow = predict(objective="reg:quantileerror", quantile_alpha=.8)
    route = future.route_duration.fillna(future.origin_trip).fillna(inputs.route_duration.median()).clip(lower=.01)
    trip = np.cbrt(typical * slow * route)
    left = (sample.promised + pd.Timedelta(days=1) - sample.approved).dt.total_seconds() / 86_400
    if not (left > 0).all() or not np.isfinite(trip).all():
        raise ValueError("Invalid transit estimate or delivery window")
    return pd.DataFrame({"transit": (trip / left).round(8), "time_left": left.round(5)}, index=sample.index)


def dispatch_scores(rows):
    pool = candidates(rows)
    features = dispatch_features(pool, travel_features(pool))
    scores = priority(pool, features, pd.Timestamp(REPLAY_START), pd.Timestamp(REPLAY_END) + pd.Timedelta(days=1))
    return scores.set_axis(pool.loc[scores.index, "order_id"])
