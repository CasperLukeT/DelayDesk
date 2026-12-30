"""Build the small, anonymised historical replay served by the React app."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from xgboost import XGBClassifier

from data import REPLAY_END, REPLAY_START, load_orders, make_features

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


def replay(orders: pd.DataFrame) -> dict:
    features = make_features(orders)
    # A late label is known once the promised calendar day has ended.
    train = (orders.day < "2018-04-01") & (orders.promised < "2018-05-01")
    calibrate = orders.day.between("2018-05-01", "2018-05-31") & (orders.promised < "2018-07-01")
    holdout = orders.day.between(REPLAY_START, REPLAY_END)
    model = XGBClassifier(
        n_estimators=180, learning_rate=0.055, max_depth=4, min_child_weight=20,
        subsample=0.9, colsample_bytree=0.9, random_state=27, n_jobs=4,
    )
    model.fit(features[train], orders.late[train])

    def margins(rows):
        return model.predict(features[rows], output_margin=True).reshape(-1, 1)

    scale = LogisticRegression().fit(margins(calibrate), orders.late[calibrate])
    sample = orders.loc[holdout].copy()
    sample["risk"] = scale.predict_proba(margins(holdout))[:, 1].round(6)
    sample["code"] = sample.order_id.map(lambda x: alias(x, 8))
    sample["seller"] = sample.seller_id.map(lambda x: alias("seller:" + x, 8))
    if not sample.code.is_unique:
        raise ValueError("Display IDs overlap")
    if sample.seller.nunique() != sample.seller_id.nunique():
        raise ValueError("Two sellers share a display code")
    metrics = {
        "train": int(train.sum()), "calibration": int(calibrate.sum()), "orders": len(sample),
        "late": int(sample.late.sum()),
        "auc": round(float(roc_auc_score(sample.late, sample.risk)), 4),
        "ap": round(float(average_precision_score(sample.late, sample.risk)), 4),
        "brier": round(float(brier_score_loss(sample.late, sample.risk)), 5),
        "predictedRate": round(float(sample.risk.mean()), 5),
    }
    print(json.dumps(metrics, indent=2))
    days = {}
    for day, batch in sample.groupby("day"):
        days[day.date().isoformat()] = [
            {
                "id": r.code, "seller": r.seller, "from": r.origin, "to": r.destination,
                "category": CATEGORIES.get(r.category, r.category.replace("_", " ").capitalize()),
                "value": round(r.merchandise, 2), "days": r.days,
                "km": None if np.isnan(r.km) else round(r.km),
                "risk": r.risk, "delay": r.delay,
            }
            for r in batch.sort_values(["risk", "code"], ascending=[False, True]).itertuples()
        ]
    return {"metrics": metrics, "days": days}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Olist CSV download from Kaggle, still zipped")
    parser.add_argument("--download", action="store_true", help="Download the ZIP only if missing")
    parser.add_argument("--audit-only", action="store_true", help="Report order coverage without fitting the model")
    parser.add_argument("--out", type=Path, default=PUBLIC / "replay.json")
    args = parser.parse_args()
    orders, counts = load_orders(args.archive, args.download)
    print(json.dumps(counts, indent=2))
    if args.audit_only:
        raise SystemExit(0)
    result = replay(orders)
    if sum(map(len, result["days"].values())) != counts["replay"]["included"]:
        raise ValueError("Replay size differs from the eligible order count")
    result["coverage"] = counts
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n",
                        encoding="utf-8", newline="\n")
