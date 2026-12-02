"""Stateless pass-through to the Presencia HR API for the locked-screen app.

The browser cannot call Presencia directly (its CORS list is fixed and we cannot change it), so the
API relays a small allowlist of employee endpoints. Nothing is stored or logged: the employee's
Presencia tokens live on their device and are forwarded as-is.
"""

from __future__ import annotations

import httpx

from app.core.errors import AppError

# (method, path below /api/) pairs the app may use. Everything else is refused.
ALLOWED: frozenset[tuple[str, str]] = frozenset(
    {
        ("POST", "login"),
        ("POST", "refresh"),
        ("GET", "profile"),
        ("GET", "employee/attendance/settings"),
        ("GET", "employee/attendance/today"),
        ("GET", "employee/attendance/history"),
        ("POST", "employee/attendance/check-in"),
        ("POST", "employee/attendance/check-out"),
        ("POST", "employee/attendance/check-in/geo"),
        ("POST", "employee/attendance/check-out/geo"),
        ("GET", "employee/leave/requests"),
        ("POST", "employee/leave/requests"),
        ("GET", "employee/leave/balances"),
        ("GET", "employee/leave/active-leave-types"),
        ("GET", "employee/holidays"),
    }
)


class PresenciaProxy:
    def __init__(self, base_url: str | None, http: httpx.AsyncClient | None = None) -> None:
        self._base = base_url.rstrip("/") if base_url else None
        self._http = http or httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=8.0))

    async def forward(
        self, method: str, path: str, *, query: str, authorization: str | None, body: bytes
    ) -> httpx.Response:
        if (method, path) not in ALLOWED:
            raise AppError(404, "not_found", "Not found")
        if self._base is None:
            raise AppError(503, "presencia_unavailable", "Presencia is not configured")
        headers = {"Accept": "application/json"}
        if authorization:
            headers["Authorization"] = authorization
        if body:
            headers["Content-Type"] = "application/json"
        url = f"{self._base}/api/{path}" + (f"?{query}" if query else "")
        try:
            return await self._http.request(method, url, headers=headers, content=body or None)
        except httpx.HTTPError as exc:
            raise AppError(502, "presencia_unreachable", "Presencia is unreachable") from exc

    async def close(self) -> None:
        await self._http.aclose()
