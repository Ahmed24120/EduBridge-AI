import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from providers import EdgeTtsProvider, PiperTtsProvider, Recording, Speech
from service import create_app

sample = {
    "provider": "piper",
    "segments": [{"voice": "en_test", "language": "en", "text": "Read this."}],
}


class MockTtsProvider(PiperTtsProvider):
    def __init__(self):
        self.calls = 0

    async def voices(self):
        return [{"id": "en_test", "language": "en", "version": "1"}]

    async def synthesize(self, body):
        self.calls += 1
        return Recording(b"RIFF" + bytes(60), "audio/wav", [(0, 0, 500)])


@pytest.fixture
def client():
    provider = MockTtsProvider()
    with TestClient(
        create_app({"piper": provider}, ""),
        base_url="http://localhost",
        client=("127.0.0.1", 1234),
    ) as c:
        yield c


def test_discovery(client):
    assert client.get("/health").json()["available"]
    assert client.get("/voices?provider=piper").json()["voices"][0]["id"] == "en_test"
    assert not client.get("/capabilities").json()[0]["pitch"]
    assert EdgeTtsProvider().capabilities()["pitch"]


def test_recording(client):
    response = client.post("/synthesize", json=sample)
    assert response.headers["x-audio-cues"] == "[[0,0,500]]"
    assert response.content.startswith(b"RIFF")
    assert response.headers["content-type"] == "audio/wav"


def test_missing_model(tmp_path: Path):
    (tmp_path / "fr_FR-broken-low.onnx").write_bytes(bytes(2000))
    assert not asyncio.run(PiperTtsProvider(tmp_path).health())


@pytest.mark.parametrize(
    "changes",
    [
        {"pitch": 5},
        {"gain": 100},
        {"segments": []},
        {"rate": 0},
        {"rate": "100"},
        {"segments": sample["segments"] * 121},
        {"url": "private"},
    ],
)
def test_invalid(client, changes):
    response = client.post("/synthesize", json={**sample, **changes})
    assert response.status_code == 422 and "private" not in response.text


def test_access(client):
    assert (
        client.get("/health", headers={"Origin": "https://unrelated.test"}).status_code
        == 403
    )
    assert client.get("/health", headers={"Host": "unrelated.test"}).status_code == 403
    assert client.post("/synthesize", json={"text": "a" * 50000}).status_code == 413
    assert (
        client.post(
            "/synthesize",
            json={**sample, "segments": [{**sample["segments"][0], "language": "fr"}]},
        ).status_code
        == 409
    )


def test_remote():
    with TestClient(create_app({"piper": MockTtsProvider()}, "x" * 32)) as c:
        assert c.get("/health").status_code == 403
        assert (
            c.get(
                "/health", headers={"Authorization": "Bearer " + "x" * 32}
            ).status_code
            == 200
        )
    with TestClient(create_app(secret="")) as c:
        assert c.get("/health").status_code == 403


def test_limit(client):
    for _ in range(20):
        assert client.post("/synthesize", json=sample).status_code == 200
    assert client.post("/synthesize", json=sample).status_code == 429


def test_edge_unavailable(monkeypatch):
    async def unavailable():
        raise OSError("Offline")

    monkeypatch.setattr("edge_tts.list_voices", unavailable)
    assert not asyncio.run(EdgeTtsProvider().health())


def test_boundaries_and_order(monkeypatch):
    class FakeStream:
        def __init__(self, text, voice, **kwargs):
            self.text = text

        async def stream(self):
            yield {
                "type": "SentenceBoundary",
                "text": self.text,
                "offset": 1000000,
                "duration": 5000000,
            }
            yield {"type": "audio", "data": bytes(6000)}

    monkeypatch.setattr("edge_tts.Communicate", FakeStream)
    body = Speech(
        provider="edge",
        segments=sample["segments"]
        + [{"language": "ar", "text": "كلمة", "voice": "ar_test"}],
    )
    result = asyncio.run(EdgeTtsProvider().synthesize(body))
    assert result.cues == [(0, 100, 600), (1, 1100, 1600)]
