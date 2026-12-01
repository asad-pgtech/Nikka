"""Decoy chat assistant (see app/services/assistant.py)."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.deps import ContainerDep, CurrentUser
from app.core.errors import bad_request, unauthorized
from app.schemas.api import AssistantIn, AssistantTextOut, AssistantTokenOut
from app.services.assistant import extract_text

router = APIRouter(prefix="/assistant", tags=["assistant"])
log = logging.getLogger(__name__)
_bearer = HTTPBearer(auto_error=False)


async def assistant_user(
    container: ContainerDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> str:
    code = container.assistant.verify_token(credentials.credentials) if credentials else None
    if code is None or await container.users_repo.get(code) is None:
        raise unauthorized()
    return code


AssistantUser = Annotated[str, Depends(assistant_user)]


def _sse(payload: dict[str, object]) -> bytes:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()


@router.post("/token", response_model=AssistantTokenOut)
async def issue_token(me: CurrentUser, container: ContainerDep) -> AssistantTokenOut:
    """Issued while unlocked; lets this device use the assistant from the locked screen."""
    token, expires_at = container.assistant.issue_token(me)
    return AssistantTokenOut(token=token, expires_at=expires_at)


@router.post("/chat")
async def chat(body: AssistantIn, me: AssistantUser, container: ContainerDep) -> StreamingResponse:
    """Server-sent events: `{"t": text}` deltas, then `{"done": true}` or `{"error": code}`."""
    container.assistant.check(me)
    deltas = container.assistant.stream(body.messages)
    # Pull the first delta before responding so provider failures surface as HTTP errors.
    try:
        first: str | None = await anext(deltas)
    except StopAsyncIteration:
        first = None

    async def events() -> AsyncIterator[bytes]:
        if first is not None:
            yield _sse({"t": first})
            try:
                async for text in deltas:
                    yield _sse({"t": text})
            except Exception as exc:  # noqa: BLE001 - the 200 is already sent; report in-band
                log.warning("assistant stream aborted: %s", type(exc).__name__)
                yield _sse({"error": "assistant_failed"})
                return
        yield _sse({"done": True})

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/extract", response_model=AssistantTextOut)
async def extract(request: Request, me: AssistantUser, name: str = "file.txt") -> AssistantTextOut:
    """Raw file body (PDF, .docx or text); `name` query param gives the file name."""
    data = await request.body()
    if not data:
        raise bad_request("empty", "Empty file")
    text, truncated = extract_text(data, name[:200])
    return AssistantTextOut(text=text, truncated=truncated)


@router.post("/transcribe", response_model=AssistantTextOut)
async def transcribe(request: Request, me: AssistantUser, container: ContainerDep) -> AssistantTextOut:
    """Raw audio body; Content-Type gives the format."""
    container.assistant.check(me)
    audio = await request.body()
    if not audio:
        raise bad_request("empty", "Empty audio")
    mime = (request.headers.get("content-type") or "audio/webm").split(";")[0].strip()
    return AssistantTextOut(text=await container.assistant.transcribe(audio, mime))
