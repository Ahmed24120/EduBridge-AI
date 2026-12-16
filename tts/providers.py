"""Speech engines. Inputs are plain text, never filenames, commands or markup."""

import asyncio
import hashlib
import html
import io
import json
import re
import wave
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import lru_cache
from importlib.metadata import version
from itertools import groupby
from pathlib import Path
from time import monotonic
from typing import Literal, Protocol

import edge_tts
import numpy as np
import onnxruntime as ort
from piper_tts import PiperConfig, PiperVoice, SynthesisConfig
from pydantic import BaseModel, ConfigDict, Field, model_validator

Language = Literal["ar", "fr", "en"]
MAX_AUDIO = 24 * 1024 * 1024


class Segment(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    text: str = Field(
        min_length=1, max_length=1600, pattern=r"^[^\x00-\x08\x0b\x0c\x0e-\x1f]+$"
    )
    language: Language
    voice: str = Field(pattern=r"^[a-zA-Z0-9_-]{2,100}$")


class Speech(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    provider: Literal["edge", "piper"]
    segments: list[Segment] = Field(min_length=1, max_length=120)
    rate: int = Field(ge=70, le=140, default=100)
    pitch: int = Field(ge=-30, le=30, default=0)
    gain: int = Field(ge=-50, le=0, default=0)

    @model_validator(mode="after")
    def bounded(self):
        if sum(len(s.text) for s in self.segments) > 8000:
            raise ValueError("Choose a shorter section")
        if len(list(groupby(s.voice for s in self.segments))) > 12:
            raise ValueError("Too many voice changes")
        if self.provider == "piper" and self.pitch:
            raise ValueError("Pitch unavailable")
        return self


@dataclass
class Recording:
    data: bytes
    mime: str
    cues: list[
        tuple[int, int, int]
    ]  # segment index, inclusive start ms, exclusive end ms


class Provider(Protocol):
    id: str

    def capabilities(self) -> dict: ...
    async def voices(self) -> list[dict]: ...
    async def synthesize(self, request: Speech) -> Recording: ...

    async def health(self) -> bool:
        return bool(await self.voices())


class EdgeTtsProvider(Provider):
    id = "edge"

    def __init__(self):
        self._voices = []
        self._expires = 0
        self._lock = asyncio.Lock()

    def capabilities(self):
        return {
            "id": self.id,
            "pitch": True,
            "rate": True,
            "gain": True,
            "format": "mp3",
            "online": True,
            "timing": "sentence-if-matched",
            "version": version("edge-tts"),
        }

    async def voices(self):
        async with self._lock:
            if monotonic() >= self._expires:
                try:
                    available = await asyncio.wait_for(
                        edge_tts.list_voices(), timeout=7
                    )
                    self._voices = [
                        {
                            "id": v["ShortName"],
                            "language": v["Locale"][:2],
                            "gender": v["Gender"],
                            "version": version("edge-tts"),
                        }
                        for v in available
                        if v["Locale"][:2] in ("ar", "fr", "en")
                        and re.fullmatch(
                            r"[\w-]+Neural", v["ShortName"], flags=re.ASCII
                        )
                    ]
                except Exception:  # noqa: BLE001 - isolate provider failures without leaking private text
                    self._voices = []
                self._expires = monotonic() + (1800 if self._voices else 30)
        return self._voices

    async def synthesize(self, request):
        audio = bytearray()
        cues = []
        for voice, group in groupby(
            enumerate(request.segments), key=lambda pair: pair[1].voice
        ):
            parts = list(group)
            stream = edge_tts.Communicate(
                " ".join(segment.text for _, segment in parts),
                voice,
                rate=f"{request.rate - 100:+d}%",
                pitch=f"{request.pitch:+d}Hz",
                volume=f"{request.gain:+d}%",
                boundary="SentenceBoundary",
                connect_timeout=7,
                receive_timeout=18,
                max_retries=1,
            )
            # Edge sends raw 48 kbps CBR MPEG frames. Use exactly the same byte clock
            # as edge-tts for joined streams. Never infer times from word counts.
            start = len(audio)
            boundaries = []
            async for chunk in stream.stream():
                if chunk["type"] == "audio":
                    audio.extend(chunk["data"])
                    if len(audio) > MAX_AUDIO:
                        raise ValueError("Audio too large")
                elif chunk["type"] == "SentenceBoundary":
                    boundaries.append(chunk)
            if len(audio) == start:
                raise RuntimeError("Empty stream")
            if len(boundaries) != len(parts):
                continue
            for (i, part), boundary in zip(parts, boundaries):
                if html.unescape(boundary["text"]).split() != part.text.split():
                    continue
                begin = round(start / 6 + boundary["offset"] / 10000)
                end = round(
                    start / 6 + (boundary["offset"] + boundary["duration"]) / 10000
                )
                if 0 <= begin < end <= len(audio) / 6 and (
                    not cues or begin >= cues[-1][2]
                ):
                    cues.append((i, begin, end))
        return Recording(bytes(audio), "audio/mpeg", cues)


@lru_cache(maxsize=32)
def fingerprint(path: Path, stat_key: tuple):
    digest = hashlib.sha256()
    for file in (path, path.with_suffix(".onnx.json")):
        with file.open("rb") as source:
            while data := source.read(262144):
                digest.update(data)
    return digest.hexdigest()


@lru_cache(maxsize=2)
def load_voice(path: Path, model_version: str):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    return PiperVoice(
        config=PiperConfig.from_dict(
            json.loads(path.with_suffix(".onnx.json").read_text())
        ),
        session=ort.InferenceSession(
            str(path), sess_options=options, providers=["CPUExecutionProvider"]
        ),
        download_dir=path.parent,
    )


class PiperTtsProvider(Provider):
    id = "piper"

    def __init__(self, directory):
        self.directory = Path(directory)
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="piper")

    def capabilities(self):
        return {
            "id": self.id,
            "pitch": False,
            "rate": True,
            "gain": True,
            "format": "wav",
            "online": False,
            "timing": "measured-sentence",
            "version": version("piper-tts"),
        }

    def installed(self):
        voices = []
        for path in sorted(self.directory.glob("*.onnx")):
            if not re.fullmatch(r"(ar|fr|en)_[A-Z]{2}-[\w-]+", path.stem):
                continue
            config = path.with_suffix(".onnx.json")
            try:
                if (
                    path.is_symlink()
                    or config.is_symlink()
                    or path.stat().st_size < 1024
                ):
                    continue
                meta = json.loads(config.read_text())
                if (
                    meta["language"]["code"][:2] != path.stem[:2]
                    or not meta["audio"]["sample_rate"]
                ):
                    continue
                rev = fingerprint(
                    path, (path.stat().st_mtime_ns, config.stat().st_mtime_ns)
                )
                voices.append(
                    {"id": path.stem, "language": path.stem[:2], "version": rev}
                )
            except (OSError, KeyError, TypeError, ValueError):
                continue
        return voices

    async def voices(self):
        return await asyncio.to_thread(self.installed)

    def render(self, request, cancelled):
        versions = {v["id"]: v["version"] for v in self.installed()}
        cues = []
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as output:
            output.setparams((1, 2, 22050, 0, "NONE", ""))
            for i, segment in enumerate(request.segments):
                if cancelled.is_set():
                    raise RuntimeError("Cancelled")
                rev = versions[segment.voice]
                model = load_voice(self.directory / (segment.voice + ".onnx"), rev)
                config = SynthesisConfig(
                    length_scale=model.config.length_scale * 100 / request.rate,
                    volume=1 + request.gain / 100,
                )
                start = output.getnframes()
                # Piper supports raw phoneme blocks. Only read the text as ordinary speech.
                plain = segment.text.replace("[[", "[ [").replace("]]", "] ]")
                for chunk in model.synthesize(plain, syn_config=config):
                    pcm = np.frombuffer(chunk.audio_int16_bytes, dtype="<i2")
                    if chunk.sample_rate != 22050 and len(pcm):
                        count = round(len(pcm) * 22050 / chunk.sample_rate)
                        pcm = np.interp(
                            np.linspace(0, len(pcm) - 1, count),
                            np.arange(len(pcm)),
                            pcm,
                        ).astype("<i2")
                    output.writeframesraw(pcm.tobytes())
                    if buffer.tell() > MAX_AUDIO or cancelled.is_set():
                        raise RuntimeError("Synthesis stopped")
                end = output.getnframes()
                if end == start:
                    raise RuntimeError("Empty segment")
                cues.append((i, round(start * 1000 / 22050), round(end * 1000 / 22050)))
        return Recording(buffer.getvalue(), "audio/wav", cues)

    async def synthesize(self, request):
        from threading import Event

        cancelled = Event()
        try:
            return await asyncio.get_running_loop().run_in_executor(
                self.worker, self.render, request, cancelled
            )
        finally:
            cancelled.set()
