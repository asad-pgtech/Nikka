"""Notification schedule: each user picks a mode for every weekday and daily slot (Bangladesh time).

Slots of each day:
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

Day = Literal["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
Slot = Literal["evening", "night", "day"]
Mode = Literal["off", "throttle", "normal"]
Slots = dict[Slot, Mode]
Schedule = dict[Day, Slots]

DAYS: tuple[Day, ...] = ("sun", "mon", "tue", "wed", "thu", "fri", "sat")
_BY_WEEKDAY: tuple[Day, ...] = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")  # datetime.weekday() order


def _same(slots: Slots) -> Schedule:
    return {d: dict(slots) for d in DAYS}


ALL_NORMAL: Schedule = _same({"evening": "normal", "night": "normal", "day": "normal"})
# The fixed weekly plan users could opt into before (Thursday evening to Saturday quiet).
LEGACY_QUIET: Schedule = {
    **_same({"evening": "throttle", "night": "throttle", "day": "normal"}),
    "thu": {"evening": "off", "night": "throttle", "day": "normal"},
    "fri": {"evening": "off", "night": "off", "day": "off"},
    "sat": {"evening": "throttle", "night": "off", "day": "off"},
}


def slot_at(now: datetime) -> tuple[Day, Slot]:
    local = now.astimezone(BD_TZ)
    day = _BY_WEEKDAY[local.weekday()]
    if local.hour < 10:
        return day, "night"
    if local.hour < 19:
        return day, "day"
    return day, "evening"


def schedule_for(user: dict[str, Any] | None) -> Schedule:
    """The user's schedule; users who never saved one keep the behavior they had before."""
    if not user:
        return _copy(ALL_NORMAL)
    stored = user.get("notify_schedule")
    if isinstance(stored, dict):
        return {d: {**ALL_NORMAL[d], **cast(Slots, stored.get(d) or {})} for d in DAYS}
    return _copy(LEGACY_QUIET if user.get("quiet_schedule") else ALL_NORMAL)


def _copy(schedule: Schedule) -> Schedule:
    return {d: dict(s) for d, s in schedule.items()}


class QuietGate:
    """Decides whether a push may go out under the recipient's schedule. Throttle state lives in
    memory: a restart forgets it, which costs at most one extra push per sender."""

    def __init__(self) -> None:
        self._last: dict[tuple[str, str], datetime] = {}

    def allow(self, to: str, sender: str, now: datetime, schedule: Schedule) -> bool:
        day, slot = slot_at(now)
        mode = schedule[day][slot]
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
