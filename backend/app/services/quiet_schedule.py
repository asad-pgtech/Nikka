"""Notification schedule: each user picks a mode for three daily slots (Bangladesh time).

Slots, the same every day:
- night:   00:00 to 09:59
- day:     10:00 to 18:59
- evening: 19:00 to 23:59

Modes:
- off:      no pushes.
- throttle: at most one push per sender every 30 minutes; skipped messages never get a catch-up push.
- normal:   one push per message.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal, cast

# Bangladesh has no daylight saving time, so a fixed offset is exact (and needs no tzdata).
BD_TZ = timezone(timedelta(hours=6), "Asia/Dhaka")
THROTTLE = timedelta(minutes=30)

Slot = Literal["evening", "night", "day"]
Mode = Literal["off", "throttle", "normal"]
Slots = dict[Slot, Mode]

ALL_NORMAL: Slots = {"evening": "normal", "night": "normal", "day": "normal"}
# What users who had the old opt-in weekly schedule got on weekdays.
LEGACY_QUIET: Slots = {"evening": "throttle", "night": "throttle", "day": "normal"}


def slot_at(now: datetime) -> Slot:
    hour = now.astimezone(BD_TZ).hour
    if hour < 10:
        return "night"
    if hour < 19:
        return "day"
    return "evening"


def slots_for(user: dict[str, Any] | None) -> Slots:
    """The user's slots; users who never saved any keep the behavior they had before."""
    if not user:
        return dict(ALL_NORMAL)
    stored = user.get("notify_slots")
    if isinstance(stored, dict):
        return {**ALL_NORMAL, **cast(Slots, stored)}
    return dict(LEGACY_QUIET if user.get("quiet_schedule") else ALL_NORMAL)


class QuietGate:
    """Decides whether a push may go out under the recipient's schedule. Throttle state lives in
    memory: a restart forgets it, which costs at most one extra push per sender."""

    def __init__(self) -> None:
        self._last: dict[tuple[str, str], datetime] = {}

    def allow(self, to: str, sender: str, now: datetime, slots: Slots) -> bool:
        mode = slots[slot_at(now)]
        if mode == "off":
            return False
        if mode == "normal":
            return True
        key = (to, sender)
        last = self._last.get(key)
        if last is not None and now - last < THROTTLE:
            return False
        self._last[key] = now
        if len(self._last) > 10_000:  # drop windows that have long expired
            self._last = {k: t for k, t in self._last.items() if now - t < THROTTLE}
        return True
