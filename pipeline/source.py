"""Fetch Olist once and check the CSV files used by the replay."""

import hashlib
import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import BadZipFile, ZipFile

URL = "https://api.kaggle.com/v1/datasets/download/olistbr/brazilian-ecommerce"
LOCK = Path(__file__).with_name("source.lock.json")


def verify(path: Path) -> None:
    # Kaggle may repackage the ZIP without changing its CSV files.
    expected = json.loads(LOCK.read_text(encoding="utf-8"))
    try:
        with ZipFile(path) as archive:
            names = archive.namelist()
            for name, spec in expected.items():
                if names.count(name) != 1:
                    raise ValueError(f"Expected one copy of {name}, found {names.count(name)}")
                if archive.getinfo(name).file_size != spec["bytes"]:
                    raise ValueError(f"Unexpected size for {name}. Check the dataset version.")
                with archive.open(name) as stream:
                    digest = hashlib.file_digest(stream, "sha256").hexdigest()
                if digest != spec["sha256"]:
                    raise ValueError(f"{name} differs from the published Olist snapshot")
    except BadZipFile as error:
        raise ValueError("Invalid archive. Download the original Olist ZIP from Kaggle.") from error


def ensure_source(path: Path, download: bool = False) -> None:
    if path.exists():
        verify(path)
        return
    if not download:
        raise FileNotFoundError(f"Missing {path}. Pass --download to fetch Olist from Kaggle.")
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as temp:
        pending = Path(temp) / "olist.zip"
        with urlopen(URL, timeout=90) as response, pending.open("wb") as file:
            shutil.copyfileobj(response, file)
        verify(pending)
        pending.rename(path)
