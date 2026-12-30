"""Replace the two inputs to dbt in a single transaction."""

import argparse
import csv
import json
from decimal import Decimal
from io import StringIO
from pathlib import Path

import psycopg2


def copy_rows(cursor, statement, records):
    with StringIO() as buffer:
        csv.writer(buffer, lineterminator="\n").writerows(records)
        buffer.seek(0)
        cursor.copy_expert(statement, buffer)


def load(path: Path) -> None:
    snapshot = json.loads(path.read_bytes(), parse_float=Decimal)
    rows = [(day, row) for day, batch in snapshot["days"].items() for row in batch]
    metrics = snapshot["metrics"]
    if not rows or len(rows) != metrics["orders"] or len(rows) != snapshot["coverage"]["replay"]["included"]:
        raise ValueError("Snapshot volume does not match the approval count")

    connection = psycopg2.connect("")
    try:
        with connection, connection.cursor() as cursor:
            cursor.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
            cursor.execute("truncate delaydesk_raw.outcomes, delaydesk_raw.approvals")
            copy_rows(cursor, """
                copy delaydesk_raw.approvals (
                    order_id, seller_id, approved_on, origin, destination, category,
                    merchandise_brl, promise_days, distance_km, risk, transit
                ) from stdin with (format csv)
            """, (
                (row["id"], row["seller"], day, row["from"], row["to"], row["category"],
                 row["value"], row["days"], row["km"], row["risk"], row["transit"]) for day, row in rows
            ))
            copy_rows(cursor, """
                copy delaydesk_raw.outcomes (order_id, days_from_promise) from stdin with (format csv)
            """, ((row["id"], row["delay"]) for _, row in rows))
            cursor.execute("""
                select count(*), count(*) filter (where days_from_promise > 0),
                       sum(merchandise_brl), sum(risk), sum(transit)
                from delaydesk_raw.approvals
                join delaydesk_raw.outcomes using (order_id)
            """)
            expected = (len(rows), metrics["late"], sum(row["value"] for _, row in rows),
                        sum(row["risk"] for _, row in rows), sum(row["transit"] for _, row in rows))
            if cursor.fetchone() != expected:
                raise ValueError("Order counts, amounts or scores changed during the load")
    finally:
        connection.close()
    print(f"Loaded {len(rows):,} orders from {len(snapshot['days'])} approval dates.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    load(parser.parse_args().snapshot)
