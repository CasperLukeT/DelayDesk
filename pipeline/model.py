"""The planner and the cutoff audit share the same tree and calendar windows."""

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from xgboost import XGBClassifier

from data import REPLAY_START


def split_masks(orders: pd.DataFrame, start: str = REPLAY_START, *,
                observed_only: bool = False) -> tuple[pd.Series, pd.Series]:
    """Leave a month for deliveries before both fitting and calibration."""
    score_at = pd.Timestamp(start)
    fit_at = score_at - pd.DateOffset(months=2)
    train = (orders.day < fit_at - pd.DateOffset(months=1)) & (orders.promised < fit_at)
    calibration = (
        (orders.day >= fit_at) & (orders.day < fit_at + pd.DateOffset(months=1))
        & (orders.promised < score_at)
    )
    if observed_only:
        completed = orders.delivered.ge(orders.approved)
        train &= completed & orders.delivered.lt(fit_at)
        calibration &= completed & orders.delivered.lt(score_at)
    return train, calibration


@dataclass
class CalibratedTree:
    tree: XGBClassifier
    scale: LogisticRegression

    def risk(self, features: pd.DataFrame) -> np.ndarray:
        margin = self.tree.predict(features, output_margin=True).reshape(-1, 1)
        return self.scale.predict_proba(margin)[:, 1].round(6)


def fit_tree(features: pd.DataFrame, late: pd.Series, train: pd.Series,
             calibration: pd.Series) -> CalibratedTree:
    tree = XGBClassifier(
        n_estimators=180, learning_rate=0.055, max_depth=4, min_child_weight=20,
        subsample=0.9, colsample_bytree=0.9, random_state=27, n_jobs=4,
    )
    tree.fit(features[train], late[train])
    margin = tree.predict(features[calibration], output_margin=True).reshape(-1, 1)
    scale = LogisticRegression().fit(margin, late[calibration])
    return CalibratedTree(tree, scale)
