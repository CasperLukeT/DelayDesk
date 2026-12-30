"""Would a buffer for slower trips help with 20 daily slots?"""

import argparse
from pathlib import Path

import pandas as pd
from sklearn.metrics import brier_score_loss

from benchmark import candidates, ranked, score_window
from data import REPLAY_START, make_features, read_source, route_history


def compare(archive: Path) -> pd.DataFrame:
    rows = read_source(archive)
    history = candidates(rows[rows.day < REPLAY_START])
    baseline = make_features(history)
    slow, _ = route_history(history, quantile=.9)
    extra = baseline.assign(slow_trip_buffer=history.days + 1 - history.approved.dt.hour / 24 - slow)
    results = []
    for month in pd.period_range("2018-01", "2018-06", freq="M"):
        start, end = str(month.start_time.date()), str(month.end_time.date())
        record = {"month": str(month)}
        for label, inputs in [("original", baseline), ("buffer", extra)]:
            scores, _ = score_window(history, inputs, start, end)
            cohort = scores[scores.excluded.isna()].copy()
            cohort["late"] = cohort.delivered.dt.normalize().gt(cohort.promised)
            picks = ranked(cohort, "refit").groupby("day").head(20)
            record["orders"] = len(cohort)
            record["slots"] = len(picks)
            record[label] = int(picks.late.sum())
            record[label + "_brier"] = brier_score_loss(cohort.late, cohort.refit)
        results.append(record)
    return pd.DataFrame(results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    result = compare(parser.parse_args().archive)
    print(result.to_string(index=False))
    for label in ["original", "buffer"]:
        hits = result[label].sum()
        brier = result[label + "_brier"].dot(result.orders) / result.orders.sum()
        print(f"{label}: {hits} flagged, precision {hits / result.slots.sum():.2%}, Brier {brier:.5f}")
