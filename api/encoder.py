"""CPU embeddings for the dispatch handbook. Only the search profile needs ONNX."""

import hashlib
from pathlib import Path

MODEL = "Xenova/all-MiniLM-L6-v2"
REVISION = "751bff37182d3f1213fa05d7196b954e230abad9"
FILES = {
    "onnx/model_quantized.onnx": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
    "tokenizer.json": "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
    "tokenizer_config.json": "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
}
DIMENSIONS = 384


def verify(path: Path, expected: str) -> None:
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
            raise ValueError(f"Unexpected contents for {path.name}")


def passage(note: dict) -> str:
    return " ".join(note[key] for key in ("title", "text", "detail", "action"))


def corpus_version(notes: list[dict]) -> str:
    lines = [REVISION, *(note["id"] + " " + passage(note) for note in notes)]
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()


class Encoder:
    def __init__(self, directory: Path):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        for filename, digest in FILES.items():
            verify(directory / Path(filename).name, digest)
        self.tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
        self.tokenizer.no_padding()
        self.tokenizer.enable_truncation(max_length=256)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        self.session = ort.InferenceSession(
            str(directory / "model_quantized.onnx"), options, providers=["CPUExecutionProvider"]
        )

    def encode(self, text: str) -> list[float]:
        import numpy as np

        # Single unpadded sequences make every token part of the mean.
        ids = np.asarray([self.tokenizer.encode(text).ids], dtype=np.int64)
        outputs = self.session.run(["last_hidden_state"], {
            "input_ids": ids,
            "attention_mask": np.ones_like(ids),
            "token_type_ids": np.zeros_like(ids),
        })
        vector = outputs[0][0].mean(axis=0)
        return (vector / np.linalg.norm(vector)).tolist()
