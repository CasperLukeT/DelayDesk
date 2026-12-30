"""Rebuild the order scores, explanations and model audit from one Olist archive."""

import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from benchmark import benchmark
from build import PUBLIC, fit_planner, replay
from data import completed_orders, read_source
from transit import dispatch_scores
from explain import explanations
from mornings import report as morning_report


def rebuild(archive: Path, download: bool) -> dict:
    rows = read_source(archive, download)
    orders, counts = completed_orders(rows)
    print(f"{len(rows):,} source orders, {counts['replay']['included']:,} eligible for replay")

    planner = fit_planner(orders)
    snapshot = replay(planner, counts, dispatch_scores(rows))
    months = explanations(planner, snapshot)
    print(f"Explained {sum(len(m['orders']) for m in months.values()):,} scores")

    # The audit needs the original approvals, including orders still unresolved at each cutoff.
    audit = benchmark(rows, snapshot)
    print("\nLate orders flagged at 20 slots per day")
    print("Period      Slots    Late    Transit   Deadline    XGBoost    Refit    Logistic")
    for period in ("july", "august", "all"):
        data = audit["periods"][period]
        queue = next(row for row in data["queues"] if row["capacity"] == 20)
        print(f"{period.title():<10}{queue['slots']:>7,}{data['late']:>8,}{queue['transit']:>11}{queue['deadline']:>11}"
              f"{queue['planner']:>11}{queue['refit']:>9}{queue['logistic']:>12}")

    checks = morning_report(rows)
    stats = checks["mornings.json"]["limits"]["20"]
    print("\nLate orders flagged at 20 morning checks per day")
    for rule in ("deadline", "pickup", "model"):
        print(f"{rule:<12} {stats[rule]['late']:>4} in {stats[rule]['checked']:,} checks")
    return {
        **checks,
        "replay.json": snapshot,
        **{f"explanations/{month}.json": report for month, report in months.items()},
        "benchmark.json": audit,
    }


def run(archive: Path, download: bool, out: Path | None) -> None:
    reports = rebuild(archive, download)
    files = {
        name: (json.dumps(report, allow_nan=False, separators=(",", ":")) + "\n").encode()
        for name, report in reports.items()
    }
    if out is None:
        changed = [name for name, data in files.items()
                   if not (PUBLIC / name).is_file() or (PUBLIC / name).read_bytes() != data]
        if changed:
            raise SystemExit("Missing or different in web/public: " + ", ".join(changed))
        print(f"\nAll {len(files)} files match web/public byte for byte.")
        return

    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out) as stage:
        for name, data in files.items():
            path = Path(stage) / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        for name in files:
            dest = out / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            (Path(stage) / name).replace(dest)
    print(f"\nWrote {len(files)} files to {out}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Olist CSV download from Kaggle, still zipped")
    parser.add_argument("--download", action="store_true", help="Download the ZIP only if missing")
    parser.add_argument("--out", type=Path, help="Write to this folder instead of checking web/public")
    args = parser.parse_args()
    run(args.archive, args.download, args.out)
