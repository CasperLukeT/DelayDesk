from pathlib import Path
import sqlite3
from zipfile import ZipFile

import numpy as np
import pandas as pd

SQL = Path(__file__).with_name("orders.sql")


def postal_centres(archive: ZipFile) -> pd.DataFrame:
    raw = pd.read_csv(archive.open("olist_geolocation_dataset.csv"), usecols=[0, 1, 2])
    raw.columns = ["zip", "lat", "lon"]
    in_brazil = raw.lat.between(-34, 6) & raw.lon.between(-74, -34)
    return raw.loc[in_brazil].groupby("zip").median()


def distance(orders: pd.DataFrame, centres: pd.DataFrame) -> np.ndarray:
    seller = np.radians(centres.reindex(orders.seller_zip).to_numpy())
    buyer = np.radians(centres.reindex(orders.buyer_zip).to_numpy())
    dlat, dlon = (buyer - seller).T
    a = np.sin(dlat / 2) ** 2 + np.cos(seller[:, 0]) * np.cos(buyer[:, 0]) * np.sin(dlon / 2) ** 2
    return 12_742 * np.arcsin(np.sqrt(np.clip(a, 0, 1)))


def load_orders(path: Path) -> pd.DataFrame:
    with ZipFile(path) as archive, sqlite3.connect(":memory:") as db:
        for name in ["orders", "customers", "order_items", "sellers", "products", "categories"]:
            file = "product_category_name_translation.csv" if name == "categories" else f"olist_{name}_dataset.csv"
            pd.read_csv(archive.open(file)).to_sql(name, db, index=False)
        orders = pd.read_sql_query(
            SQL.read_text(encoding="utf-8"), db,
            parse_dates=["purchased", "approved", "promised", "delivered"],
        )
        orders["km"] = distance(orders, postal_centres(archive))
    if not orders.order_id.is_unique:
        raise ValueError("The order join produced duplicate dispatch decisions")
    orders["day"] = orders.approved.dt.normalize()
    orders["days"] = (orders.promised - orders.day).dt.days
    orders["delay"] = (orders.delivered.dt.normalize() - orders.promised).dt.days
    orders["late"] = orders.delay.gt(0).astype(int)
    return orders


def past_transit(orders: pd.DataFrame, group: str, minimum: int) -> pd.Series:
    """Median transit from completed deliveries available before each approval."""
    history = orders.sort_values(["delivered", "order_id"]).copy()
    history["transit"] = (history.delivered - history.approved).dt.total_seconds() / 86_400
    history["typical"] = (
        history.groupby(group)["transit"].rolling(100, min_periods=minimum).median()
        .reset_index(level=0, drop=True)
    )
    left = orders[[group, "approved"]].sort_values("approved").reset_index()
    return pd.merge_asof(
        left, history[[group, "delivered", "typical"]], by=group,
        left_on="approved", right_on="delivered", allow_exact_matches=False,
    ).set_index("index").typical.reindex(orders.index)


def make_features(orders: pd.DataFrame) -> pd.DataFrame:
    route = orders.assign(lane=orders.origin + "-" + orders.destination)
    usual = past_transit(route, "lane", 12).fillna(past_transit(orders, "destination", 12))
    return pd.DataFrame({
        "window_days": orders.days,
        "route_duration": usual,
        "route_slack": orders.days + 1 - orders.approved.dt.hour / 24 - usual,
        "seller_duration": past_transit(orders, "seller_id", 5),
        "approval_hours": (orders.approved - orders.purchased).dt.total_seconds() / 3600,
        "weekday": orders.approved.dt.weekday,
        "interstate": (orders.origin != orders.destination).astype(int),
        "distance_km": orders.km,
        "freight": orders.freight,
        "merchandise": orders.merchandise,
        "weight_g": orders.weight_g,
        "units": orders.units,
    })
