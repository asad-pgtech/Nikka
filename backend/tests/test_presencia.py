from __future__ import annotations

import httpx
from fastapi.testclient import TestClient

from app.services.presencia import PresenciaProxy


def test_relays_allowlisted_paths_only(client: TestClient) -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(400, text="Reason required for late check-in.")

    client.app.state.container.presencia = PresenciaProxy(  # type: ignore[attr-defined]
        "https://hr.example", http=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )
    resp = client.post(
        "/api/presencia/employee/attendance/check-in?x=1",
        json={"lateReason": ""},
        headers={"Authorization": "Bearer abc"},
    )
    assert resp.status_code == 400 and resp.text == "Reason required for late check-in."
    assert str(seen[0].url) == "https://hr.example/api/employee/attendance/check-in?x=1"
    assert seen[0].headers["authorization"] == "Bearer abc"

    assert client.get("/api/presencia/admin/employees").status_code == 404
    assert client.delete("/api/presencia/login").status_code == 405
    assert len(seen) == 1
