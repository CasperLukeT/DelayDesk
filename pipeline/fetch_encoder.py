"""Download only the pinned MiniLM network and tokenizer files."""

import argparse
import shutil
import time
from pathlib import Path
from urllib.request import urlopen

from api.encoder import FILES, MODEL, REVISION, verify


def fetch(directory: Path):
    directory.mkdir(exist_ok=True, parents=True)
    for filename, digest in FILES.items():
        path = directory / Path(filename).name
        if path.exists():
            verify(path, digest)
            continue
        url = f"https://huggingface.co/{MODEL}/resolve/{REVISION}/{filename}?download=true"
        partial = path.with_suffix(".part")
        for attempt in range(3):
            try:
                with urlopen(url, timeout=90) as response, partial.open("wb") as stream:
                    shutil.copyfileobj(response, stream)
                verify(partial, digest)
                partial.replace(path)
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2 ** attempt)
            finally:
                partial.unlink(missing_ok=True)
        print(f"Verified {path.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    fetch(parser.parse_args().directory)
