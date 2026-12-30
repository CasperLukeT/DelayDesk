"""Publish the delay breakdown from the daily dbt mart."""

import argparse
import json
from contextlib import closing
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor

MIN_ORDERS = 30


def build_report() -> dict:
    groups = {}
    query = Path(__file__).with_name("segment_report.sql").read_text(encoding="utf-8")
    with closing(psycopg2.connect("")) as conn, conn.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(query, (MIN_ORDERS,))
        for row in cursor:
            group = groups.setdefault(row["segment_type"], {"count": row["group_count"], "rows": []})
            group["rows"].append({
                "key": row["segment"],
                "orders": int(row["orders"]),
                "late": int(row["late"]),
                "forecast": float(row["forecast"]),
                "daysLate": int(row["days_late"]),
                "july": {"orders": int(row["jul_orders"]), "late": int(row["jul_late"])},
                "august": {"orders": int(row["aug_orders"]), "late": int(row["aug_late"])},
            })
    if set(groups) != {"seller", "category", "destination"}:
        raise ValueError("Missing groups in the segment report")
    return {"minimum": MIN_ORDERS, "groups": groups}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Write the JSON to this file instead of stdout")
    args = parser.parse_args()
    report = json.dumps(build_report(), allow_nan=False, separators=(",", ":"))
    if args.out:
        args.out.write_text(report + "\n", encoding="utf-8", newline="\n")
    else:
        print(report)
