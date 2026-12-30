"""Rank handbook evidence for the API, using the same parameters as the browser."""

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path

from . import lexical
from .encoder import DIMENSIONS, MODEL, REVISION, Encoder, corpus_version

PUBLIC = Path(__file__).resolve().parents[1] / "web/public"


@dataclass(frozen=True)
class Match:
    id: str
    cosine: float | None
    keyword_rank: int | None


def load_vectors(notes: list[dict]) -> dict:
    index = json.loads((PUBLIC / "embeddings.json").read_bytes())
    if (index["model"], index["revision"], index["corpus"]) != (MODEL, REVISION, corpus_version(notes)):
        raise ValueError("Rebuild the handbook vectors with python -m pipeline.embed_playbook")
    if set(index["vectors"]) != {note["id"] for note in notes}:
        raise ValueError("Handbook notes and embedding IDs differ")
    for vector in index["vectors"].values():
        if len(vector) != DIMENSIONS or not math.isclose(math.hypot(*vector), 1, abs_tol=1e-5):
            raise ValueError("Invalid handbook embedding")
    return index


class Retriever:
    def __init__(self, playbook: dict, directory: str = "", *, use_postgres: bool = False):
        self.playbook = playbook
        self.mode = "keyword"
        self.encoder = None
        self.store = None
        if directory:
            self.encoder = Encoder(Path(directory))
            self.index = load_vectors(playbook["notes"])
            self.mode = "memory"
            if use_postgres:
                from .vector_store import VectorStore

                self.store = VectorStore(self.index["corpus"], self.index["vectors"])
                self.mode = "pgvector"

    def ready(self) -> bool:
        """Check one saved vector against the entire revision without running the encoder."""
        if self.store:
            try:
                self.store.similarities(next(iter(self.index["vectors"].values())))
            except ConnectionError:
                return False
        return True

    def search(self, question: str, limit: int = 3) -> list[Match]:
        text = question.strip()
        if not text:
            return []
        hits = lexical.search(self.playbook, text, 5)
        ranks = {key: pos for pos, key in enumerate(hits, 1)}
        if not self.encoder or re.fullmatch(r"DD-\d{2}", text.upper()):
            return [Match(key, None, ranks[key]) for key in hits[:limit]]

        query = self.encoder.encode(text)
        if self.store:
            similarities = self.store.similarities(query)
        else:
            similarities = {
                key: sum(x * y for x, y in zip(query, vector, strict=True))
                for key, vector in self.index["vectors"].items()
            }

        def score(key: str) -> float:
            bonus = self.index["keywordBonus"] / ranks[key] if key in ranks else 0
            return similarities[key] + bonus

        candidates = [
            note["id"] for note in self.playbook["notes"]
            if note["id"] in ranks or similarities[note["id"]] >= self.index["minCosine"]
        ]
        ordered = sorted(candidates, key=score, reverse=True)
        return [Match(key, round(similarities[key], 5), ranks.get(key)) for key in ordered[:limit]]
