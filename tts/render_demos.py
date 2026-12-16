"""Opt-in release task. Render only the two bundled public lessons with CPU Piper."""

import asyncio
import hashlib
import json
import re
import subprocess
from pathlib import Path

from install_voices import MODELS
from providers import PiperTtsProvider, Speech

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/demo-audio"
VOICES = {
    "ar": "ar_JO-clartts-medium",
    "en": "en_US-ljspeech-medium",
    "fr": "fr_FR-siwis-medium",
}


async def main():
    provider = PiperTtsProvider(MODELS)
    manifest = {}
    OUTPUT.mkdir(exist_ok=True)
    for course in ["water-cycle", "adding-fractions"]:
        lesson = json.loads((ROOT / f"src/assets/demo/{course}.json").read_text())
        assert lesson["id"] == course and lesson["source"] == "demo"
        for section in lesson["sections"]:
            versions = section["adaptations"]["LANGUAGE"]["translations"]
            for version in [
                {"lang": "en", "paragraphs": section["paragraphs"]},
                *versions,
            ]:
                lang = version["lang"]
                text = "\n\n".join(version["paragraphs"])
                parts = re.split(r"(?<=[.!?؟])\s+|\n+", text)
                voice = VOICES[lang]
                audio = await provider.synthesize(
                    Speech(
                        provider="piper",
                        rate=85,
                        segments=[
                            {"text": s, "voice": voice, "language": lang} for s in parts
                        ],
                    )
                )
                key = f"{course}-{section['id']}-{lang}"
                if not re.fullmatch("[a-z-]+", key):
                    raise ValueError("Invalid demo identifier")
                path = OUTPUT / (key + ".mp3")
                await asyncio.to_thread(
                    subprocess.run,
                    [
                        "ffmpeg",
                        "-v",
                        "error",
                        "-y",
                        "-i",
                        "pipe:0",
                        "-map_metadata",
                        "-1",
                        "-codec:a",
                        "libmp3lame",
                        "-b:a",
                        "64k",
                        str(path),
                    ],
                    input=audio.data,
                    check=True,
                )
                manifest[key] = {
                    "voice": voice,
                    "source": hashlib.sha256(text.encode()).hexdigest(),
                    "digest": hashlib.sha256(path.read_bytes()).hexdigest(),
                    "cues": audio.cues,
                }
                print(key, audio.cues[-1][-1], flush=True)
    (ROOT / "src/app/core/demo-audio.json").write_text(
        json.dumps(manifest, indent=2) + "\n"
    )


if __name__ == "__main__":
    asyncio.run(main())
