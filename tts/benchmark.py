"""Opt-in integration test with public sample sentences only."""

import asyncio
import json
import resource
import subprocess
import time
from pathlib import Path

import psutil
from install_voices import MODELS
from providers import EdgeTtsProvider, PiperTtsProvider, Speech

SAMPLES = {
    "ar": "تساعدنا الشبكات الحاسوبية على تبادل المعلومات والموارد بين الأجهزة بطريقة منظمة وآمنة.",
    "fr": "Un réseau informatique permet aux appareils de communiquer et de partager des ressources.",
    "en": "A computer network allows connected devices to exchange information and share resources.",
}
CANDIDATES = [
    "ar-SA-HamedNeural",
    "ar-SA-ZariyahNeural",
    "ar-EG-SalmaNeural",
    "ar-EG-ShakirNeural",
    "fr-FR-DeniseNeural",
    "fr-FR-HenriNeural",
    "fr-FR-YvesNeural",
    "fr-FR-YvetteNeural",
    "en-US-JennyNeural",
    "en-US-GuyNeural",
    "en-US-AriaNeural",
]
OUT = Path(__file__).parent / "test-output"


async def main(local_only=False):
    OUT.mkdir(exist_ok=True)
    results = []
    for provider in [PiperTtsProvider(MODELS), EdgeTtsProvider()]:
        if local_only and provider.id == "edge":
            break
        voices = {v["id"]: v for v in await provider.voices()}
        (OUT / (provider.id + "-catalog.json")).write_text(json.dumps(voices, indent=2))
        for name in CANDIDATES if provider.id == "edge" else voices:
            if name not in voices:
                print("Not listed", name, flush=True)
                continue
            language = voices[name]["language"]
            for rate in (100, 120):
                data = Speech(
                    provider=provider.id,
                    segments=[
                        {"language": language, "voice": name, "text": SAMPLES[language]}
                    ],
                    rate=rate,
                )
                item = {"voice": name, "rate": rate}
                try:
                    start = time.perf_counter()
                    cpu = time.process_time()
                    audio = await asyncio.wait_for(provider.synthesize(data), 35)
                    item.update(
                        seconds=round(time.perf_counter() - start, 3),
                        cpu=round(time.process_time() - cpu, 3),
                        rss=round(psutil.Process().memory_info().rss / 1048576),
                        peak=round(
                            resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
                        ),
                        bytes=len(audio.data),
                        cues=audio.cues,
                    )
                    path = OUT / f"{name}-{rate}.{provider.capabilities()['format']}"
                    path.write_bytes(audio.data)
                    decoded = (
                        await asyncio.to_thread(
                            subprocess.run,
                            [
                                "ffmpeg",
                                "-v",
                                "error",
                                "-i",
                                str(path),
                                "-ac",
                                "1",
                                "-ar",
                                "16000",
                                "-f",
                                "s16le",
                                "-",
                            ],
                            check=True,
                            capture_output=True,
                        )
                    ).stdout
                    if not any(decoded):
                        raise ValueError("Empty recording")
                    item.update(duration=round(len(decoded) / 32000, 3))
                except Exception as e:  # noqa: BLE001 - report each failed provider and keep measuring
                    item.update(error=type(e).__name__)
                print(item, flush=True)
                results.append(item)
                (
                    OUT / ("local.json" if local_only else "measurements.json")
                ).write_text(json.dumps(results, indent=2))


if __name__ == "__main__":
    import sys

    asyncio.run(main("--local" in sys.argv))
