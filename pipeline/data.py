import sqlite3
from contextlib import closing
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pandas as pd

from source import ensure_source

SQL = Path(__file__).with_name("orders.sql")
REPLAY_START, REPLAY_END = "2018-07-01", "2018-08-26"
KEYS = {
    "orders": ["order_id"],
    "customers": ["customer_id"],
    "order_items": ["order_id", "order_item_id"],
    "sellers": ["seller_id"],
    "products": ["product_id"],
    "categories": ["product_category_name"],
}


def postal_centres(archive: ZipFile) -> pd.DataFrame:
    raw = pd.read_csv(archive.open("olist_geolocation_dataset.csv"), usecols=[
        "geolocation_zip_code_prefix", "geolocation_lat", "geolocation_lng",
    ])
    raw.columns = ["zip", "lat", "lon"]
    in_brazil = raw.lat.between(-34, 6) & raw.lon.between(-74, -34)
    return raw.loc[in_brazil].groupby("zip").median()


def distance(orders: pd.DataFrame, centres: pd.DataFrame) -> np.ndarray:
    seller = np.radians(centres.reindex(orders.seller_zip).to_numpy())
    buyer = np.radians(centres.reindex(orders.buyer_zip).to_numpy())
    dlat, dlon = (buyer - seller).T
    a = np.sin(dlat / 2) ** 2 + np.cos(seller[:, 0]) * np.cos(buyer[:, 0]) * np.sin(dlon / 2) ** 2
    return 12_742 * np.arcsin(np.sqrt(np.clip(a, 0, 1)))


def import_tables(archive: ZipFile, db: sqlite3.Connection) -> None:
    for table, keys in KEYS.items():
        file = "product_category_name_translation.csv" if table == "categories" else f"olist_{table}_dataset.csv"
        frame = pd.read_csv(archive.open(file))
        if frame[keys].isna().any().any() or frame.duplicated(keys).any():
            raise ValueError(f"{table} has missing or duplicate keys in {keys}")
        frame.to_sql(table, db, index=False)


def reconcile(db: sqlite3.Connection, rows: pd.DataFrame) -> None:
    """Check order grain, item count and amounts before any cohort filters."""
    expected = db.execute("""
        SELECT (SELECT COUNT(*) FROM orders), COUNT(*),
               SUM(ROUND(price * 100)), SUM(ROUND(freight_value * 100))
        FROM order_items
    """).fetchone()
    observed = (
        len(rows), int(rows.units.sum()),
        int((rows.merchandise * 100).round().sum()), int((rows.freight * 100).round().sum()),
    )
    if not rows.order_id.is_unique or observed != expected:
        raise ValueError(f"Order, unit or value totals changed after joins: {observed} vs {expected}")
    required = ["purchased", "approved", "promised", "delivered", "origin", "destination", "seller_id"]
    missing = rows.loc[rows.excluded.isna(), required].isna().sum()
    if missing.any():
        raise ValueError(f"Eligible orders have missing fields: {missing[missing > 0].to_dict()}")


def coverage(rows: pd.DataFrame) -> dict:
    eligible = rows.excluded.isna()
    return {
        "orders": len(rows),
        "items": int(rows.units.sum()),
        "included": int(eligible.sum()),
        "includedItems": int(rows.loc[eligible, "units"].sum()),
        "excluded": rows.excluded.value_counts().to_dict(),
    }


def read_source(path: Path, download: bool = False) -> pd.DataFrame:
    ensure_source(path, download)
    with ZipFile(path) as archive, closing(sqlite3.connect(":memory:")) as db:
        import_tables(archive, db)
        rows = pd.read_sql_query(
            SQL.read_text(encoding="utf-8"), db,
            parse_dates=["purchased", "approved", "pickup", "promised", "delivered"],
        )
        reconcile(db, rows)
        rows["day"] = rows.approved.dt.normalize()
        rows["km"] = distance(rows, postal_centres(archive))
    return rows


def completed_orders(rows: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    window = rows.day.between(REPLAY_START, REPLAY_END)
    counts = {"source": coverage(rows), "replay": coverage(rows[window])}
    orders = rows.loc[rows.excluded.isna()].drop(columns="excluded").reset_index(drop=True)
    orders["days"] = (orders.promised - orders.day).dt.days
    orders["delay"] = (orders.delivered.dt.normalize() - orders.promised).dt.days
    orders["late"] = orders.delay.gt(0).astype(int)
    return orders, counts


def past_transit(orders: pd.DataFrame, group: str, minimum: int, quantile: float = .5) -> pd.Series:
    """Transit times from deliveries completed strictly before each approval."""
    completed = orders.delivered.ge(orders.approved)
    history = orders.loc[completed, [group, "approved", "delivered", "order_id"]].sort_values(
        ["delivered", "order_id"]
    )
    history["transit"] = (history.delivered - history.approved).dt.total_seconds() / 86_400
    window = history.groupby(group)["transit"].rolling(100, min_periods=minimum)
    times = window.median() if quantile == .5 else window.quantile(quantile)
    history["typical"] = times.reset_index(level=0, drop=True)
    left = orders[[group, "approved"]].sort_values("approved").reset_index()
    return pd.merge_asof(
        left, history[[group, "delivered", "typical"]], by=group,
        left_on="approved", right_on="delivered", allow_exact_matches=False,
    ).set_index("index").typical.reindex(orders.index)


def route_history(orders: pd.DataFrame, quantile: float = .5) -> tuple[pd.Series, pd.Series]:
    route = orders.assign(lane=orders.origin + "-" + orders.destination)
    lane = past_transit(route, "lane", 12, quantile)
    destination = past_transit(orders, "destination", 12, quantile)
    return lane.fillna(destination), lane.isna()


def make_features(orders: pd.DataFrame) -> pd.DataFrame:
    usual, _ = route_history(orders)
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
