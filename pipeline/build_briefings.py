"""Generate reviewable examples for the static demo with the local dispatch API."""

import argparse
import json
from contextlib import closing
from http.client import HTTPConnection

from api.assistant import MODEL, verify
from api.main import ask, assistant, notes, retriever
from api.models import AnswerDraft, Question
from api.retrieval import PUBLIC

EXAMPLES = [
    ("august", "How did travel time compare with earliest deadline in July and August?", "DD-02"),
    ("priority", "Which orders should go first for express shipping at 20 slots per day?", "DD-01"),
    ("baseline", "What would a random queue have caught at 20 orders a day?", "DD-12"),
    ("route", "Which routes in São Paulo should we investigate first?", "DD-03"),
    ("seller", "Why should we check both months before contacting seller 664C29A9?", "DD-13"),
    ("forecast", "At 20 slots per day, how many delays were forecast and observed in the travel time queue?", "DD-05"),
    ("cost", "Under the example costs, how often must faster shipping prevent a delay to break even?", "DD-06"),
    ("pilot", "How do we know if faster shipping actually prevents delays?", "DD-07"),
    ("savings", "How much did Olist save by using express delivery?", None),
]


def metadata(path: str) -> dict:
    with closing(HTTPConnection(assistant.host, timeout=10)) as connection:
        connection.request("GET", path)
        response = connection.getresponse()
        if response.status != 200:
            raise OSError("Could not read the local model version")
        return json.load(response)


def generate() -> dict:
    if not assistant.host:
        raise ValueError("Configure Ollama before building the examples")
    models = metadata("/api/tags")["models"]
    local = next(model for model in models if model["name"] == MODEL)
    examples = []
    for key, question, _ in EXAMPLES:
        answer = ask(Question(question=question))
        if answer.status == "sources_only":
            raise ValueError(f"{key} needs review ({answer.reason})")
        examples.append({
            "key": key, "question": question,
            **answer.model_dump(include={"status", "reason", "points"}, exclude_none=True),
            "sources": [note.id for note in answer.sources],
        })
    return {
        "model": MODEL, "modelDigest": local["digest"], "ollama": metadata("/api/version")["version"],
        "encoder": retriever.index["model"], "corpus": retriever.index["corpus"],
        "retrieval": retriever.mode, "examples": examples,
    }


def check(snapshot: dict) -> None:
    if snapshot["model"] != MODEL or snapshot["corpus"] != retriever.index["corpus"]:
        raise ValueError("The model or the playbook has changed. Rebuild the saved answers.")
    for (key, question, expected), entry in zip(EXAMPLES, snapshot["examples"], strict=True):
        if (entry["key"], entry["question"]) != (key, question):
            raise ValueError(f"Question changed for {key}")
        candidates = [match.id for match in retriever.search(question)]
        if not set(entry["sources"]) <= set(candidates):
            raise ValueError(f"Saved source no longer retrieved for {key}")
        draft = AnswerDraft(points=entry["points"])
        if expected is None:
            if entry["status"] != "no_evidence" or draft.points:
                raise ValueError(f"Expected an abstention for {key}")
        elif entry["status"] != "answered" or not draft.points or entry["sources"] != [expected]:
            raise ValueError(f"Review the answer and citation for {key}")
        else:
            verify(draft, notes[expected])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check saved examples without calling Ollama")
    args = parser.parse_args()
    if retriever.mode == "keyword":
        raise SystemExit("Start the search or assistant profile to enable MiniLM")
    data = json.loads((PUBLIC / "briefings.json").read_bytes()) if args.check else generate()
    check(data)
    if not args.check:
        print(json.dumps(data, ensure_ascii=False, indent=2))
