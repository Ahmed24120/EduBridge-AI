"""Run on loopback in development. A non-loopback caller always needs a server token."""

import asyncio
import hmac
import json
import os
import time
from collections import deque
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from install_voices import MODELS
from providers import MAX_AUDIO, EdgeTtsProvider, PiperTtsProvider, Speech

ORIGINS = ["http://localhost:4200", "http://127.0.0.1:4200"]
LOCAL = {"localhost", "127.0.0.1", "::1"}
ProviderName = Literal["edge", "piper"]


def create_app(engines=None, secret=None):
    providers = (
        engines
        if engines is not None
        else {"edge": EdgeTtsProvider(), "piper": PiperTtsProvider(MODELS)}
    )
    token = os.environ.get("TTS_SERVICE_TOKEN", "") if secret is None else secret
    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    api.add_middleware(
        CORSMiddleware,
        allow_origins=ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        expose_headers=["X-Audio-Cues"],
    )
    windows = (deque(), deque())
    processing = asyncio.Semaphore(2)

    @api.middleware("http")
    async def guard(request, call_next):
        origin = request.headers.get("origin")
        if token:
            if len(token) < 32 or not hmac.compare_digest(
                request.headers.get("authorization", "").encode(),
                ("Bearer " + token).encode(),
            ):
                return Response(status_code=403)
        elif (
            not request.client
            or request.client.host not in LOCAL
            or request.url.hostname not in LOCAL
            or (origin is not None and origin not in ORIGINS)
        ):
            return Response(status_code=403)
        if request.method != "OPTIONS":
            write = request.method == "POST"
            calls = windows[int(write)]
            now = time.monotonic()
            while calls and now - calls[0] > 60:
                calls.popleft()
            if len(calls) >= (20 if write else 90):
                return Response(
                    status_code=429,
                    headers={
                        "Retry-After": "60",
                        **(
                            {"Access-Control-Allow-Origin": origin}
                            if origin in ORIGINS
                            else {}
                        ),
                    },
                )
            calls.append(now)
            if write:
                size = request.headers.get("content-length", "")
                if (
                    not size.isdecimal()
                    or len(size) > 5
                    or int(size) > 48000
                    or request.headers.get("transfer-encoding")
                ):
                    return Response(status_code=413)
                if (
                    request.headers.get("content-type", "").split(";")[0]
                    != "application/json"
                ):
                    return Response(status_code=415)
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @api.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"error": "Invalid speech request"}, status_code=422)

    @api.get("/health")
    async def health(provider: ProviderName = "piper"):
        return {"available": await providers[provider].health()}

    @api.get("/capabilities")
    async def capabilities():
        return [p.capabilities() for p in providers.values()]

    @api.get("/voices")
    async def voices(provider: ProviderName):
        engine = providers[provider]
        return {**engine.capabilities(), "voices": await engine.voices()}

    @api.post("/synthesize")
    async def synthesize(body: Speech, request: Request):
        engine = providers[body.provider]
        valid = {(v["id"], v["language"]) for v in await engine.voices()}
        if any((s.voice, s.language) not in valid for s in body.segments):
            raise HTTPException(409, "Voice unavailable for this language")
        if processing.locked():
            raise HTTPException(429, "Busy")
        async with processing:
            job = asyncio.create_task(engine.synthesize(body))
            try:
                async with asyncio.timeout(48):
                    while not job.done():
                        if await request.is_disconnected():
                            raise HTTPException(499, "Cancelled")
                        await asyncio.wait({job}, timeout=0.2)
                    result = await job
                    if not 44 < len(result.data) <= MAX_AUDIO:
                        raise ValueError("Invalid recording")
                    return Response(
                        result.data,
                        media_type=result.mime,
                        headers={
                            "X-Audio-Cues": json.dumps(
                                result.cues, separators=(",", ":")
                            )
                        },
                    )
            except HTTPException:
                raise
            except Exception:  # noqa: BLE001 - isolate provider failures without leaking private text
                raise HTTPException(503, "Synthesis unavailable") from None
            finally:
                job.cancel()

    return api


app = create_app()
