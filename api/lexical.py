"""Build a small BM25 index that the browser can also search without a server."""

import math
import re
import unicodedata
from collections import Counter, defaultdict


def terms(text: str, index: dict) -> list[str]:
    folded = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return [
        index["aliases"].get(word, word)
        for word in re.findall("[a-z0-9]+", folded)
        if len(word) > 1 and word not in index["ignore"]
    ]


def build_index(notes: list[dict], aliases: dict, ignore: list[str]) -> dict:
    index = {"notes": notes, "aliases": aliases, "ignore": ignore}
    documents = {}
    frequency = Counter()
    for note in notes:
        text = " ".join((note["title"], note["title"], note["text"], note["detail"], note["action"]))
        counts = Counter(terms(text, index))
        documents[note["id"]] = counts
        frequency.update(counts.keys())

    size = len(documents)
    mean_length = sum(doc.total() for doc in documents.values()) / size
    weights = defaultdict(dict)
    k1, b = 1.5, 0.75
    for note_id, counts in documents.items():
        penalty = k1 * (1 - b + b * counts.total() / mean_length)
        for term, count in counts.items():
            idf = math.log1p((size - frequency[term] + 0.5) / (frequency[term] + 0.5))
            weights[term][note_id] = round(idf * count * (k1 + 1) / (count + penalty), 6)
    return {**index, "weights": weights}


def search(index: dict, query: str, limit: int = 5) -> list[str]:
    """Return citation IDs in relevance order. A bare ID goes straight to its note."""
    query = query.strip()
    if not query:
        return [note["id"] for note in index["notes"][:limit]]
    if re.fullmatch(r"DD-\d{2}", query.upper()):
        return [note["id"] for note in index["notes"] if note["id"] == query.upper()]

    words = list(dict.fromkeys(terms(query, index)))
    scores = []
    for note in index["notes"]:
        note_id = note["id"]
        hits = [index["weights"].get(word, {}).get(note_id, 0) for word in words]
        score = sum(hits)
        if sum(bool(w) for w in hits) >= min(2, len(words)) and score >= 0.6:
            scores.append((note_id, score))
    scores.sort(key=lambda hit: -hit[1])
    return [note_id for note_id, value in scores[:limit] if value >= scores[0][1] * 0.35]
