from __future__ import annotations

import json
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.services.assistant import AssistantService
from tests.simclient import SimClient

CONFIG = {"assistant_base_url": "https://llm.test/v1", "assistant_api_key": "k", "assistant_model": "m"}


def _install(client: TestClient, handler: Any) -> list[dict[str, Any]]:
    """Replace the provider with a mock; returns the list of request bodies it received."""
    seen: list[dict[str, Any]] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        seen.append(json.loads(request.content))
        return handler(request)

    container = client.app.state.container  # type: ignore[attr-defined]
    container.assistant = AssistantService(
        container.settings, http=httpx.AsyncClient(transport=httpx.MockTransport(wrapped))
    )
    return seen


def _sse_reply(*parts: str) -> httpx.Response:
    lines = [f"data: {json.dumps({'choices': [{'delta': {'content': p}}]})}" for p in parts]
    return httpx.Response(200, text="\n\n".join([*lines, "data: [DONE]"]) + "\n\n")


def _events(resp: httpx.Response) -> list[dict[str, Any]]:
    return [json.loads(line[5:]) for line in resp.text.splitlines() if line.startswith("data:")]


def _device_token(client: TestClient) -> str:
    a = SimClient(client, "A")
    a.register()
    a.login()
    return a.post("/api/assistant/token").json()["token"]


def test_chat_streams_reply_with_token(make_client) -> None:  # type: ignore[no-untyped-def]
    client = make_client(**CONFIG)
    seen = _install(client, lambda _: _sse_reply("Hel", "lo!"))
    token = _device_token(client)
    body = {"messages": [{"role": "user", "content": "hi"}]}

    resp = client.post("/api/assistant/chat", json=body, headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")
    assert _events(resp) == [{"t": "Hel"}, {"t": "lo!"}, {"done": True}]
    sent = seen[0]
    assert sent["model"] == "m" and sent["stream"] is True
    assert sent["messages"][0]["role"] == "system"
    assert sent["messages"][1:] == [{"role": "user", "content": "hi"}]


def test_chat_rejects_session_tokens_and_bad_input(make_client) -> None:  # type: ignore[no-untyped-def]
    client = make_client(**CONFIG)
    _install(client, lambda _: _sse_reply("x"))
    a = SimClient(client, "A")
    a.register()
    a.login()
    body = {"messages": [{"role": "user", "content": "hi"}]}
    # A session token is not an assistant token.
    assert a.post("/api/assistant/chat", json=body).status_code == 401
    assert client.post("/api/assistant/chat", json=body).status_code == 401

    token = a.post("/api/assistant/token").json()["token"]
    auth = {"Authorization": f"Bearer {token}"}
    ends_with_assistant = {"messages": [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}]}
    assert client.post("/api/assistant/chat", json=ends_with_assistant, headers=auth).status_code == 422
    system_role = {"messages": [{"role": "system", "content": "x"}]}
    assert client.post("/api/assistant/chat", json=system_role, headers=auth).status_code == 422


def test_chat_rate_limited_and_provider_errors(make_client) -> None:  # type: ignore[no-untyped-def]
    client = make_client(assistant_per_hour=2, **CONFIG)
    replies = iter([_sse_reply("ok"), httpx.Response(500, text="boom")])
    _install(client, lambda _: next(replies))
    auth = {"Authorization": f"Bearer {_device_token(client)}"}
    body = {"messages": [{"role": "user", "content": "hi"}]}

    assert client.post("/api/assistant/chat", json=body, headers=auth).status_code == 200
    failed = client.post("/api/assistant/chat", json=body, headers=auth)
    assert failed.status_code == 502 and failed.json()["detail"]["code"] == "assistant_failed"
    limited = client.post("/api/assistant/chat", json=body, headers=auth)
    assert limited.status_code == 429


def test_chat_unavailable_when_not_configured(client: TestClient) -> None:
    auth = {"Authorization": f"Bearer {_device_token(client)}"}
    resp = client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "hi"}]}, headers=auth)
    assert resp.status_code == 503 and resp.json()["detail"]["code"] == "assistant_unavailable"


def test_images_use_vision_model_and_docs_are_inlined(make_client) -> None:  # type: ignore[no-untyped-def]
    client = make_client(assistant_vision_model="vision", **CONFIG)
    seen = _install(client, lambda _: _sse_reply("ok"))
    auth = {"Authorization": f"Bearer {_device_token(client)}"}
    img = "data:image/png;base64,iVBORw0KGgo="
    body = {
        "messages": [
            {"role": "user", "content": "", "docs": [{"name": "a.txt", "text": "hello doc"}]},
            {"role": "assistant", "content": "read it"},
            {"role": "user", "content": "what is this?", "images": [img]},
        ]
    }
    assert client.post("/api/assistant/chat", json=body, headers=auth).status_code == 200
    sent = seen[0]
    assert sent["model"] == "vision"
    assert "[Attached file: a.txt]\nhello doc" in sent["messages"][1]["content"]
    assert sent["messages"][3]["content"][1] == {"type": "image_url", "image_url": {"url": img}}

    doc = client.post("/api/assistant/extract?name=n.txt", content=b"plain text", headers=auth)
    assert doc.json() == {"text": "plain text", "truncated": False}
