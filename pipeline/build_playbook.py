"""Compile the Markdown handbook and its search index for both versions of DelayDesk."""

import argparse
import json
import re
from pathlib import Path

from api.lexical import build_index

ROOT = Path(__file__).resolve().parents[1]
HANDBOOK = ROOT / "playbook/README.md"
OUTPUT = ROOT / "web/public/playbook.json"

IGNORE = """
about actually am an and are as at be been by can could did do does explain for from get got had has
have happen happens how if in into is it its many me much my of on or our per please should than that
the their there these they this to up us use was we were what when where which who why will with would you your
""".split()
ALIASES = {
    "aug": "august", "jul": "july", "sp": "paulo", "brazilian": "brazil",
    "cancelled": "cancel", "canceled": "cancel", "cancellations": "cancel",
    "excluded": "exclude", "exclusions": "exclude", "missing": "exclude",
    "deadlines": "deadline", "dates": "date", "ties": "tie", "tied": "tie",
    "orders": "order", "queues": "queue", "policies": "rule", "policy": "rule", "rules": "rule",
    "customers": "customer", "sellers": "seller", "merchants": "seller", "merchant": "seller",
    "escalating": "escalate", "escalation": "escalate", "trial": "pilot",
    "delays": "delay", "delayed": "late", "deliveries": "delivery", "delivered": "delivery",
    "categories": "category", "states": "state", "destinations": "destination", "routes": "route",
    "lanes": "route", "lane": "route", "slots": "slot", "limit": "capacity", "limits": "capacity",
    "features": "feature", "inputs": "feature", "variables": "feature", "approved": "approval",
    "costs": "cost", "spend": "spending", "breakeven": "break", "profitable": "pay",
    "prevented": "prevent", "prevention": "prevent", "experiment": "pilot", "experiments": "pilot",
    "probabilities": "probability", "forecasts": "forecast",
    "prediction": "forecast", "predictions": "forecast", "forecasted": "forecast",
    "flagged": "catch", "caught": "catch", "flag": "catch", "prioritise": "first", "prioritize": "first",
    "scores": "score", "upgrades": "upgrade", "rankings": "ranking", "rank": "ranking",
    "recorded": "observed", "expected": "forecast", "estimates": "estimate",
    "comparison": "compare", "comparing": "compare", "changes": "change", "changed": "change",
}


def read_notes() -> list[dict]:
    sections = HANDBOOK.read_text(encoding="utf-8").split("\n## ")[1:]
    notes = []
    for section in sections:
        heading, kind, text, detail, action, links = section.strip().split("\n\n")
        note_id, title = heading.split(" · ", 1)
        if not re.fullmatch(r"DD-\d{2}", note_id) or any(row["id"] == note_id for row in notes):
            raise ValueError(f"Invalid or duplicate note number: {note_id}")
        if not action.startswith("**Next step** "):
            raise ValueError(f"{note_id} needs an operational next step")
        match = re.fullmatch(
            r"\[([^]]+)\]\(https://casperluket\.github\.io/DelayDesk/#([a-z]+)\) · "
            r"\[([^]]+)\]\(\.\./([^)]+)\)", links,
        )
        if not match:
            raise ValueError(f"{note_id} needs a dashboard link and a repository source")
        label, view, source_label, path = match.groups()
        source = (ROOT / path.split("#")[0]).resolve()
        if not source.is_relative_to(ROOT) or not source.is_file() or view != label.lower():
            raise ValueError(f"Invalid source or dashboard link for {note_id}")
        notes.append({
            "id": note_id, "title": title, "kind": kind.strip("*"), "text": text, "detail": detail,
            "action": action.removeprefix("**Next step** "), "view": view,
            "source": path, "sourceLabel": source_label,
        })
    if not notes:
        raise ValueError("No playbook notes found")
    return notes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the packaged playbook is stale")
    args = parser.parse_args()
    index = build_index(read_notes(), ALIASES, IGNORE)
    content = json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != content:
            raise SystemExit("Rebuild the handbook with python -m pipeline.build_playbook")
    else:
        OUTPUT.write_text(content, encoding="utf-8", newline="\n")
    print(f"{len(index['notes'])} notes and {len(index['weights'])} search terms")
