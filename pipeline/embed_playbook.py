"""Encode each handbook section once for both the browser and PostgreSQL."""

import argparse
import json
from pathlib import Path

from api.encoder import Encoder, MODEL, REVISION, corpus_version, passage
from api.retrieval import load_vectors

PUBLIC = Path(__file__).resolve().parents[1] / "web/public"


def build(notes: list[dict], directory: Path):
    encoder = Encoder(directory)
    vectors = {
        note["id"]: [round(value, 7) for value in encoder.encode(passage(note))]
        for note in notes
    }
    index = {
        "model": MODEL, "revision": REVISION, "corpus": corpus_version(notes),
        "minCosine": 0.35, "keywordBonus": 0.15, "vectors": vectors,
    }
    (PUBLIC / "embeddings.json").write_text(
        json.dumps(index, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Embedded {len(vectors)} notes with {MODEL}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group(required=True)
    options.add_argument("directory", nargs="?", type=Path, help="Local folder prepared by pipeline.fetch_encoder")
    options.add_argument("--check", action="store_true", help="Validate the saved vectors without loading MiniLM")
    args = parser.parse_args()
    notes = json.loads((PUBLIC / "playbook.json").read_bytes())["notes"]
    if not args.check:
        build(notes, args.directory)
    load_vectors(notes)
