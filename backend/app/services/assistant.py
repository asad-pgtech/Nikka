"""Decoy chat assistant: relays a conversation to an OpenAI-compatible chat API and streams the reply.

The locked screen is a chat with an AI assistant (spec F2). It works before unlock, so it is
authorised by a long-lived per-device token issued while unlocked, not by a session token.
Conversations are never stored server-side.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import Settings
from app.core.errors import AppError, too_many
from app.core.security import TokenSigner
from app.services.rate_limit import SlidingWindowLimiter

log = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "Your name is Claude. You are a friendly, helpful AI assistant in a mobile chat app. "
    "Reply in the language the user writes in. Keep answers clear and reasonably short for a phone "
    "screen; use Markdown only for lists or code."
)
MAX_HISTORY = 20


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

    async def stream(self, messages: list[dict[str, str]]) -> AsyncIterator[str]:
        """Yield text deltas. Raises AppError(502) if the provider fails before the first delta."""
        s = self._settings
        body: dict[str, Any] = {
            "model": s.assistant_model,
            "stream": True,
            "max_tokens": s.assistant_max_tokens,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *messages[-MAX_HISTORY:]],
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

    async def close(self) -> None:
        await self._http.aclose()
