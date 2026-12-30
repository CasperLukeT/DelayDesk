"""Build the planner's TreeSHAP explanations, one file per approval month."""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from xgboost import DMatrix

from build import PUBLIC, PlannerFit, alias, fit_planner
from data import completed_orders, read_source, route_history
from model import CalibratedTree

INPUTS = {
    "window_days": ("Promised window", "days"),
    "route_duration": ("Typical transit", "days"),
    "route_slack": ("Delivery buffer", "days"),
    "seller_duration": ("Seller transit", "days"),
    "approval_hours": ("Approval time", "hours"),
    "weekday": ("Approval day", "weekday"),
    "interstate": ("State crossing", "boolean"),
    "distance_km": ("Direct distance", "km"),
    "freight": ("Freight", "BRL"),
    "merchandise": ("Order value", "BRL"),
    "weight_g": ("Total weight", "g"),
    "units": ("Quantity", "items"),
}


def decompose(model: CalibratedTree, features: pd.DataFrame) -> tuple[float, np.ndarray]:
    """Logistic calibration is affine in log-odds space, so the pieces stay additive."""
    raw = model.tree.get_booster().predict(DMatrix(features), pred_contribs=True).astype(float)
    if not np.all(raw[:, -1] == raw[0, -1]):
        raise ValueError("Expected one shared tree baseline")
    slope = model.scale.coef_[0, 0]
    base = round(float(model.scale.intercept_[0] + slope * raw[0, -1]), 8)
    terms = (slope * raw[:, :-1]).round(6)
    reconstructed = 1 / (1 + np.exp(-(base + terms.sum(axis=1))))
    if not np.allclose(reconstructed, model.risk(features), rtol=0, atol=1e-6):
        raise ValueError("Contributions do not reconstruct the calibrated probabilities")
    return base, terms


def display_value(value: float) -> float | int | None:
    if pd.isna(value):
        return None
    rounded = round(float(value), 2)
    return int(rounded) if rounded.is_integer() else rounded


def explanations(fit: PlannerFit, replay: dict) -> dict:
    x = fit.holdout
    if list(x.columns) != list(INPUTS):
        raise ValueError("Feature definitions differ from the planner")
    base, terms = decompose(fit.model, x)
    _, fallback = route_history(fit.orders)
    expected = {(date, r["id"]): r["risk"] for date, batch in replay["days"].items() for r in batch}
    fields = [{"key": key, "label": label, "unit": unit} for key, (label, unit) in INPUTS.items()]
    months = {}
    for i, risk, values, impact in zip(x.index, fit.model.risk(x), x.to_numpy(), terms, strict=True):
        day = fit.orders.day.at[i].date().isoformat()
        code = alias(fit.orders.order_id.at[i], 8)
        if expected.pop((day, code), None) != risk:
            raise ValueError(f"{day} order {code} does not match the planner")
        month = months.setdefault(day[:7], {"baseLogOdds": base, "fields": fields, "orders": {}})
        month["orders"][code] = {
            "history": "destination" if fallback.at[i] else "route",
            "values": [display_value(v) for v in values],
            "logOdds": impact.tolist(),
        }
    if expected:
        raise ValueError("Some planner orders have no explanation")
    return months


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Olist ZIP used to build the planner")
    parser.add_argument("--out", type=Path, default=PUBLIC / "explanations")
    parser.add_argument("--check", action="store_true", help="Verify existing explanations without replacing them")
    args = parser.parse_args()
    orders, _ = completed_orders(read_source(args.archive))
    reports = explanations(fit_planner(orders), json.loads((PUBLIC / "replay.json").read_bytes()))
    for key, report in reports.items():
        path = args.out / f"{key}.json"
        text = json.dumps(report, allow_nan=False, separators=(",", ":")) + "\n"
        if args.check:
            if text != path.read_text(encoding="utf-8"):
                raise SystemExit(f"Explanations changed for {key}")
        else:
            args.out.mkdir(exist_ok=True, parents=True)
            path.write_text(text, encoding="utf-8", newline="\n")
        print(key, len(report["orders"]), "orders explained")
