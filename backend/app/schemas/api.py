"""REST request/response models (see docs/PROTOCOL.md)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator
from typing_extensions import Annotated

from app.schemas.common import B64Id, Code, DisplayName, Key32, Sig64, StrictModel, Username


class ConfigOut(BaseModel):
    max_file_bytes: int
    chunk_bytes: int
    max_payload_bytes: int
    autolock_default_seconds: int
    media_ttl_days: int
    vapid_public_key: str | None


class RegisterIn(StrictModel):
    code: Code
    display_name: DisplayName
    username: Username | None = None
    identity_key: Key32
    agreement_key: Key32
    agreement_key_sig: Sig64
    discoverable: bool = True


class CodeOut(BaseModel):
    code: str


class ChallengeIn(StrictModel):
    code: Code


class ChallengeOut(BaseModel):
    nonce: str
    expires_at: int


class SessionIn(StrictModel):
    code: Code
    nonce: B64Id
    signature: Sig64


class SessionOut(BaseModel):
    token: str
    expires_at: int


class MeOut(BaseModel):
    code: str
    display_name: str
    username: str | None = None
    discoverable: bool
    show_last_seen: bool = True


class MePatch(StrictModel):
    display_name: DisplayName | None = None
    username: Username | None = None
    discoverable: bool | None = None
    show_last_seen: bool | None = None


class PublicUser(BaseModel):
    code: str
    display_name: str
    username: str | None = None
    identity_key: str
    agreement_key: str
    agreement_key_sig: str


class Friend(PublicUser):
    status: Literal["pending", "accepted", "declined", "blocked"]
    direction: Literal["incoming", "outgoing"]
    blocked_by_me: bool
    request_ts: int | None
    request_sig: str | None
    accept_ts: int | None
    accept_sig: str | None
    updated_at: int
    # Epoch ms the friend last went offline; null unless both sides share last seen.
    last_seen: int | None = None


class FriendsOut(BaseModel):
    friends: list[Friend]


Ts = Annotated[int, Field(ge=0, le=10**14)]


class FriendRequestIn(StrictModel):
    to: Code
    ts: Ts
    signature: Sig64


class FriendAcceptIn(StrictModel):
    ts: Ts
    signature: Sig64


class StatusOut(BaseModel):
    status: str


class MediaCreateIn(StrictModel):
    to: Code
    size: int = Field(ge=1)
    chunk_count: int = Field(ge=1)


class MediaCreateOut(BaseModel):
    blob_id: str
    chunk_bytes: int


class MediaStatusOut(BaseModel):
    blob_id: str
    size: int
    chunk_count: int
    received: list[int]
    complete: bool


class PushKeys(StrictModel):
    p256dh: Annotated[str, StringConstraints(min_length=1, max_length=256, pattern=r"^[A-Za-z0-9_\-=+/]+$")]
    auth: Annotated[str, StringConstraints(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_\-=+/]+$")]


Endpoint = Annotated[str, StringConstraints(min_length=8, max_length=2048, pattern=r"^https://")]


class PushSubscribeIn(StrictModel):
    endpoint: Endpoint
    keys: PushKeys


class PushUnsubscribeIn(StrictModel):
    endpoint: Endpoint


class AssistantDoc(StrictModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    text: Annotated[str, StringConstraints(max_length=60000)]


ImageDataUrl = Annotated[
    str, StringConstraints(max_length=2_000_000, pattern=r"^data:image/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$")
]


class AssistantMessage(StrictModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(max_length=8000)]
    images: Annotated[list[ImageDataUrl], Field(max_length=4)] = []
    docs: Annotated[list[AssistantDoc], Field(max_length=3)] = []


class AssistantIn(StrictModel):
    messages: Annotated[list[AssistantMessage], Field(min_length=1, max_length=60)]

    @field_validator("messages")
    @classmethod
    def _ends_with_user(cls, value: list[AssistantMessage]) -> list[AssistantMessage]:
        if value[-1].role != "user":
            raise ValueError("last message must be from the user")
        if any(not (m.content.strip() or m.images or m.docs) for m in value):
            raise ValueError("messages must not be empty")
        return value


class AssistantTextOut(BaseModel):
    text: str
    truncated: bool = False


class AssistantTokenOut(BaseModel):
    token: str
    expires_at: int
