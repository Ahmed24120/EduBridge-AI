"""Explicit, integrity-checked install from Piper's voice registry. Never run by the web service."""

import argparse
import hashlib
import json
import os
import re
import urllib.request
from pathlib import Path

BASE = "https://huggingface.co/rhasspy/piper-voices"
MODELS = Path(os.environ.get("PIPER_MODEL_DIR", Path(__file__).parent / "models"))


def install(name, voice):
    if not re.fullmatch(r"(ar|fr|en)_[A-Z]{2}-[\w-]+", name):
        raise ValueError("Select an Arabic, French or English voice")
    for path, info in voice["files"].items():
        filename = path.rsplit("/", 1)[-1]
        if filename not in (name + ".onnx", name + ".onnx.json", "MODEL_CARD"):
            continue
        destination = MODELS / (
            name + ".MODEL_CARD" if filename == "MODEL_CARD" else filename
        )
        if (
            destination.exists()
            and hashlib.md5(destination.read_bytes()).hexdigest() == info["md5_digest"]
        ):
            continue
        if info["size_bytes"] > 100_000_000:
            raise ValueError("Choose a lightweight model")
        print("Downloading", filename, flush=True)
        tmp = destination.with_suffix(destination.suffix + ".part")
        try:
            digest = hashlib.md5()
            with (
                urllib.request.urlopen(
                    BASE + "/resolve/main/" + path, timeout=120
                ) as remote,
                tmp.open("wb") as file,
            ):
                while chunk := remote.read(262144):
                    file.write(chunk)
                    digest.update(chunk)
                    if file.tell() > info["size_bytes"]:
                        raise ValueError("Oversized file")
            if (
                tmp.stat().st_size != info["size_bytes"]
                or digest.hexdigest() != info["md5_digest"]
            ):
                raise ValueError("Registry checksum mismatch for " + name)
            tmp.replace(destination)
        finally:
            tmp.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("voices", nargs="*")
    parser.add_argument(
        "--install",
        action="store_true",
        help="Install named voices after reviewing their cards",
    )
    args = parser.parse_args()
    with urllib.request.urlopen(BASE + "/raw/main/voices.json", timeout=30) as f:
        registry = json.load(f)
    for key in args.voices or sorted(registry):
        if key[:3] not in ("ar_", "fr_", "en_"):
            continue
        voice = registry[key]
        card = next(p for p in voice["files"] if p.endswith("MODEL_CARD"))
        print(key, BASE + "/blob/main/" + card, flush=True)
        if args.install and args.voices:
            MODELS.mkdir(parents=True, exist_ok=True)
            install(key, voice)
