"""Build the small, anonymised historical replay served by the React app."""

import argparse
import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from data import REPLAY_END, REPLAY_START, completed_orders, make_features, read_source
from transit import dispatch_scores
from model import CalibratedTree, fit_tree, split_masks

PUBLIC = Path(__file__).resolve().parents[1] / "web/public"
CATEGORIES = {
    "bed_bath_table": "Home textiles", "health_beauty": "Health & beauty",
    "sports_leisure": "Sports & leisure", "housewares": "Housewares",
    "furniture_decor": "Furniture & decor", "computers_accessories": "Computer accessories",
    "watches_gifts": "Watches & gifts", "auto": "Automotive", "garden_tools": "Garden tools",
    "cool_stuff": "Lifestyle", "construction_tools_construction": "Construction tools",
    "home_confort": "Home comfort", "consoles_games": "Games & consoles",
    "fashion_bags_accessories": "Bags & accessories", "perfumery": "Fragrances",
    "arts_and_craftmanship": "Arts & crafts", "books_general_interest": "General books",
    "books_imported": "Imported books", "books_technical": "Technical books",
    "construction_tools_lights": "Work lighting", "construction_tools_safety": "Safety equipment",
    "costruction_tools_garden": "Landscaping tools", "costruction_tools_tools": "General tools",
    "fashio_female_clothing": "Women's clothing", "fashion_male_clothing": "Men's clothing",
    "fashion_shoes": "Footwear", "fashion_sport": "Sportswear",
    "fashion_underwear_beach": "Underwear & swimwear", "cine_photo": "Photo & video",
    "dvds_blu_ray": "DVDs & Blu-ray", "market_place": "Marketplace",
    "furniture_bedroom": "Bedroom furniture", "furniture_living_room": "Living room furniture",
    "furniture_mattress_and_upholstery": "Mattresses & upholstery",
    "kitchen_dining_laundry_garden_furniture": "Kitchen, dining, laundry & garden furniture",
    "small_appliances_home_oven_and_coffee": "Ovens & coffee makers",
}


def alias(value: str, length: int) -> str:
    return hashlib.sha256(value.encode()).hexdigest()[:length].upper()


@dataclass
class PlannerFit:
    model: CalibratedTree
    orders: pd.DataFrame
    holdout: pd.DataFrame
    train_size: int
    calibration_size: int


def fit_planner(orders: pd.DataFrame) -> PlannerFit:
    features = make_features(orders)
    train, calibrate = split_masks(orders)
    holdout = orders.day.between(REPLAY_START, REPLAY_END)
    model = fit_tree(features, orders.late, train, calibrate)
    return PlannerFit(model, orders, features[holdout], int(train.sum()), int(calibrate.sum()))


def replay(fit: PlannerFit, counts: dict, scores: pd.DataFrame) -> dict:
    sample = fit.orders.loc[fit.holdout.index].copy()
    sample = sample.join(scores, on="order_id", validate="one_to_one")
    if sample.transit.isna().any():
        raise ValueError("An approval is missing its transit ranking")
    sample["risk"] = fit.model.risk(fit.holdout)
    sample["code"] = sample.order_id.map(lambda x: alias(x, 8))
    sample["seller"] = sample.seller_id.map(lambda x: alias("seller:" + x, 8))
    if not sample.code.is_unique:
        raise ValueError("Display IDs overlap")
    if sample.seller.nunique() != sample.seller_id.nunique():
        raise ValueError("Two sellers share a display code")
    metrics = {
        "train": fit.train_size, "calibration": fit.calibration_size, "orders": len(sample),
        "late": int(sample.late.sum()),
        "auc": round(float(roc_auc_score(sample.late, sample.risk)), 4),
        "ap": round(float(average_precision_score(sample.late, sample.risk)), 4),
        "brier": round(float(brier_score_loss(sample.late, sample.risk)), 5),
        "predictedRate": round(float(sample.risk.mean()), 5),
    }
    days = {}
    for day, batch in sample.groupby("day"):
        days[day.date().isoformat()] = [
            {
                "id": r.code, "seller": r.seller, "from": r.origin, "to": r.destination,
                "category": CATEGORIES.get(r.category, r.category.replace("_", " ").capitalize()),
                "value": round(r.merchandise, 2), "days": r.days,
                "km": None if np.isnan(r.km) else round(r.km),
                "transit": r.transit, "timeLeft": r.time_left, "risk": r.risk, "delay": r.delay,
            }
            for r in batch.sort_values(["risk", "code"], ascending=[False, True]).itertuples()
        ]
    if sum(map(len, days.values())) != counts["replay"]["included"]:
        raise ValueError("Replay size differs from the eligible order count")
    return {"metrics": metrics, "days": days, "coverage": counts}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Olist CSV download from Kaggle, still zipped")
    parser.add_argument("--download", action="store_true", help="Download the ZIP only if missing")
    parser.add_argument("--audit-only", action="store_true", help="Report order coverage without fitting the model")
    parser.add_argument("--out", type=Path, default=PUBLIC / "replay.json")
    args = parser.parse_args()
    rows = read_source(args.archive, args.download)
    orders, counts = completed_orders(rows)
    print(json.dumps(counts, indent=2))
    if args.audit_only:
        raise SystemExit(0)
    result = replay(fit_planner(orders), counts, dispatch_scores(rows))
    print(json.dumps(result["metrics"], indent=2))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n",
                        encoding="utf-8", newline="\n")
