"""Publish the daily forecast checks used by the morning replay."""

import argparse
import json
from contextlib import closing
from pathlib import Path

import psycopg2


def build_report() -> dict:
    mornings = {}
    with closing(psycopg2.connect("")) as conn, conn.cursor() as cursor:
        cursor.execute("""
            select checked_on, area, due, forecast, missed, still_open, due_today, needs_review
            from delaydesk.mart_forecast_monitor
            order by checked_on, area collate "C"
        """)
        for day, area, due, forecast, missed, pending, today, review in cursor:
            areas = mornings.setdefault(day.isoformat(), {})
            if area in areas:
                raise ValueError(f"Repeated forecast check for {area} on {day}")
            areas[area] = {
                "due": due, "forecast": float(forecast), "missed": missed,
                "open": pending, "today": today, "review": review,
            }

    if not mornings or any("BR" not in areas or "SP" not in areas for areas in mornings.values()):
        raise ValueError("Missing daily forecast checks")
    return mornings


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Write the JSON to this file instead of stdout")
    args = parser.parse_args()
    report = json.dumps(build_report(), allow_nan=False, separators=(",", ":"))
    if args.out:
        args.out.write_text(report + "\n", encoding="utf-8", newline="\n")
    else:
        print(report)
