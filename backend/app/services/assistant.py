"""Decoy chat assistant: relays a conversation to an OpenAI-compatible chat API and streams the reply.

The locked screen is a chat with an AI assistant (spec F2). It works before unlock, so it is
authorised by a long-lived per-device token issued while unlocked, not by a session token.
Conversations are never stored server-side.
"""

from __future__ import annotations

import io
import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import Settings
from app.core.errors import AppError, bad_request, too_many
from app.core.security import TokenSigner
from app.schemas.api import AssistantMessage
from app.services.rate_limit import SlidingWindowLimiter

log = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "Your name is Polygon AI Bot. You are a friendly, helpful AI assistant in a mobile chat app. "
    "If asked what model you are, say you run on open-source AI models. "
    "Reply in the language the user writes in. Keep answers clear and reasonably short for a phone "
    "screen; use Markdown only for lists or code. Users may attach images or documents; document "
    "text is included in their message after an [Attached file: name] marker."
)
MAX_HISTORY = 20
MAX_IMAGES = 4  # most recent images sent to the vision model; older ones become a placeholder
MAX_DOC_CHARS = 60_000


def extract_text(data: bytes, name: str) -> tuple[str, bool]:
    """Plain text from a PDF, Word (.docx) or text file. Returns (text, truncated)."""
    lower = name.lower()
    try:
        if lower.endswith(".pdf"):
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(data))
            text = "\n\n".join((page.extract_text() or "") for page in reader.pages)
        elif lower.endswith(".docx"):
            from docx import Document

            text = "\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)
        else:
            text = data.decode("utf-8", errors="replace")
    except Exception as exc:  # noqa: BLE001 - any parser failure means "unreadable file"
        log.info("extract failed for %s: %s", lower.rsplit(".", 1)[-1], type(exc).__name__)
        raise bad_request("unreadable_file", "Could not read this file") from exc
    text = text.strip()
    if not text:
        raise bad_request("unreadable_file", "No text found in this file")
    return text[:MAX_DOC_CHARS], len(text) > MAX_DOC_CHARS


def unavailable() -> AppError:
    return AppError(503, "assistant_unavailable", "Assistant is unavailable")


class AssistantService:
    def __init__(self, settings: Settings, http: httpx.AsyncClient | None = None) -> None:
        self._settings = settings
        self._signer = TokenSigner(f"{settings.session_secret}|assistant", settings.assistant_token_days * 86400)
        self.limiter = SlidingWindowLimiter(settings.assistant_per_hour, 3600)
        self._http = http or httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=10.0))

    @property
    def enabled(self) -> bool:
        s = self._settings
        return bool(s.assistant_base_url and s.assistant_api_key and s.assistant_model)

    def issue_token(self, code: str) -> tuple[str, int]:
        return self._signer.issue(code)

    def verify_token(self, token: str) -> str | None:
        return self._signer.verify(token)

    def check(self, code: str) -> None:
        """Raise before streaming starts, so errors are proper HTTP responses."""
        if not self.enabled:
            raise unavailable()
        if not self.limiter.allow(code):
            raise too_many()

    def provider_messages(self, messages: list[AssistantMessage]) -> tuple[list[dict[str, Any]], bool]:
        """Map chat history to OpenAI-style messages. Returns (messages, has_images)."""
        recent = messages[-MAX_HISTORY:]
        budget = MAX_IMAGES if self._settings.assistant_vision_model else 0
        keep: set[tuple[int, int]] = set()
        for i in range(len(recent) - 1, -1, -1):
            for j in range(len(recent[i].images) - 1, -1, -1):
                if len(keep) < budget:
                    keep.add((i, j))
        out: list[dict[str, Any]] = []
        for i, m in enumerate(recent):
            text = m.content
            for doc in m.docs:
                text += f"\n\n[Attached file: {doc.name}]\n{doc.text}"
            dropped = sum(1 for j in range(len(m.images)) if (i, j) not in keep)
            if dropped:
                text += "\n\n[image not available]" * dropped
            kept = [img for j, img in enumerate(m.images) if (i, j) in keep]
            if kept:
                parts: list[dict[str, Any]] = [{"type": "text", "text": text.strip() or "(image)"}]
                parts += [{"type": "image_url", "image_url": {"url": url}} for url in kept]
                out.append({"role": m.role, "content": parts})
            else:
                out.append({"role": m.role, "content": text.strip()})
        return out, bool(keep)

    async def stream(self, messages: list[AssistantMessage]) -> AsyncIterator[str]:
        """Yield text deltas. Raises AppError(502) if the provider fails before the first delta."""
        s = self._settings
        history, has_images = self.provider_messages(messages)
        body: dict[str, Any] = {
            "model": s.assistant_vision_model if has_images else s.assistant_model,
            "stream": True,
            "max_tokens": s.assistant_max_tokens,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *history],
        }
        url = f"{(s.assistant_base_url or '').rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {s.assistant_api_key}"}
        async with self._http.stream("POST", url, json=body, headers=headers) as resp:
            if resp.status_code != 200:
                detail = (await resp.aread())[:300]
                log.warning("assistant provider error status=%s body=%r", resp.status_code, detail)
                if resp.status_code == 429:
                    raise AppError(429, "assistant_busy", "Assistant is busy, try again shortly")
                raise AppError(502, "assistant_failed", "Assistant failed to answer")
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                try:
                    choice = json.loads(data)["choices"][0]
                except (ValueError, KeyError, IndexError, TypeError):
                    continue
                text = (choice.get("delta") or {}).get("content")
                if text:
                    yield text

    async def transcribe(self, audio: bytes, mime: str) -> str:
        s = self._settings
        if not (self.enabled and s.assistant_stt_model):
            raise unavailable()
        ext = {"audio/mp4": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/webm": "webm", "audio/ogg": "ogg"}
        name = f"speech.{ext.get(mime, 'webm')}"
        resp = await self._http.post(
            f"{(s.assistant_base_url or '').rstrip('/')}/audio/transcriptions",
            headers={"Authorization": f"Bearer {s.assistant_api_key}"},
            data={"model": s.assistant_stt_model, "response_format": "json"},
            files={"file": (name, audio, mime)},
        )
        if resp.status_code != 200:
            log.warning("transcription error status=%s body=%r", resp.status_code, resp.text[:300])
            raise AppError(502, "assistant_failed", "Could not transcribe audio")
        return str(resp.json().get("text", "")).strip()

    async def close(self) -> None:
        await self._http.aclose()
