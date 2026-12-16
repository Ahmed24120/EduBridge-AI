"""Opt-in CPU-only test. Refuse Python network connections during real inference."""

import asyncio
import io
import sys
import wave

from benchmark import OUT, SAMPLES
from install_voices import MODELS
from providers import PiperTtsProvider, Speech


def block_network(event, args):
    if event in {"socket.connect", "socket.getaddrinfo", "socket.sendto"}:
        raise PermissionError("Network forbidden in the local synthesis test")


async def verify():
    sys.addaudithook(block_network)
    provider = PiperTtsProvider(MODELS)
    names = ["ar_JO-clartts-medium", "fr_FR-siwis-medium", "en_US-ljspeech-medium"]
    installed = {v["id"] for v in await provider.voices()}
    if not set(names) <= installed:
        raise RuntimeError("Install the three evaluation models first")
    speech = Speech(
        provider="piper",
        segments=[
            {"voice": name, "language": name[:2], "text": SAMPLES[name[:2]]}
            for name in names
        ],
    )
    recording = await provider.synthesize(speech)
    with wave.open(io.BytesIO(recording.data)) as wav:
        duration = round(1000 * wav.getnframes() / wav.getframerate())
    assert [i for i, _, _ in recording.cues] == [0, 1, 2]
    previous = 0
    for _, start, end in recording.cues:
        assert start == previous and start < end
        previous = end
    assert previous == duration
    OUT.mkdir(exist_ok=True)
    (OUT / "mixed-piper.wav").write_bytes(recording.data)
    print("Piper CPU, network guard enabled, sentence times (ms)", recording.cues)


if __name__ == "__main__":
    asyncio.run(verify())
