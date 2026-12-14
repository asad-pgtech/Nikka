"""Relay for the Presencia employee API (see app/services/presencia.py)."""

from __future__ import annotations

from fastapi import APIRouter, Request, Response

from app.api.deps import ContainerDep

router = APIRouter(tags=["presencia"])


@router.api_route("/presencia/{path:path}", methods=["GET", "POST"])
async def relay(path: str, request: Request, container: ContainerDep) -> Response:
    upstream = await container.presencia.forward(
        request.method,
        path,
        query=request.url.query,
        authorization=request.headers.get("authorization"),
        body=await request.body() if request.method == "POST" else b"",
    )
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "text/plain"),
        headers={"Cache-Control": "no-store"},
    )
