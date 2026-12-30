"""Compare keyword and hybrid rankings on the labelled playbook questions."""

import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen

from api.lexical import search

ROOT = Path(__file__).resolve().parents[1]
QUESTIONS = json.loads((ROOT / "playbook/questions.json").read_bytes())
PLAYBOOK = json.loads((ROOT / "web/public/playbook.json").read_bytes())


def evaluate(retrieve, show_misses=False):
    first = top_three = rejected = 0
    for case in QUESTIONS:
        question, expected = case["question"], case["source"]
        result = retrieve(question)
        if expected is None:
            rejected += not result
        else:
            first += expected in result[:1]
            top_three += expected in result[:3]
        if show_misses and (result or [None])[0] != expected:
            print(question, "->", result[:3], "expected", expected)
    return first, top_three, rejected


def compare(retrieve, show_misses=False):
    total = sum(case["source"] is not None for case in QUESTIONS)
    print(f"{total} labelled questions and {len(QUESTIONS) - total} unrelated questions")
    print("Method       First   Top 3   Unrelated left unanswered")
    def report(label, fn):
        first, top_three, rejected = evaluate(fn, show_misses)
        print(f"{label:<12} {first:>5}   {top_three:>5}   {rejected:>5}")
        return first, top_three, rejected

    report("Keywords", lambda text: search(PLAYBOOK, text, 3))
    return report("Hybrid", retrieve)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8001")
    parser.add_argument("--misses", action="store_true")
    parser.add_argument("--check", action="store_true", help="Check the published hybrid results")
    args = parser.parse_args()

    def remote(question):
        body = json.dumps({"question": question, "limit": 3}).encode()
        request = Request(args.url.rstrip("/") + "/api/v1/retrieve", data=body,
                          headers={"Content-Type": "application/json"})
        with urlopen(request, timeout=15) as response:
            result = json.load(response)
        if result["backend"] != "pgvector":
            raise ValueError("Start the search service with PostgreSQL and pgvector")
        return [match["note"]["id"] for match in result["matches"]]

    scores = compare(remote, args.misses)
    if args.check and scores != (20, 23, 6):
        raise SystemExit(f"Review the published retrieval comparison. Hybrid scores changed to {scores}")
