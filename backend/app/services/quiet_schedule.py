"""Quiet schedule: an opt-in weekly plan that limits push notifications (Bangladesh time).

- Silent:    Thursday 19:00 to Saturday 19:59. No pushes.
- Every:     Sunday to Thursday 10:00 to 18:59. One push per message, as without the schedule.
- Throttled: all other times. At most one push per sender every 30 minutes; skipped messages
             never get a catch-up push.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Literal

# Bangladesh has no daylight saving time, so a fixed offset is exact (and needs no tzdata).
BD_TZ = timezone(timedelta(hours=6), "Asia/Dhaka")
THROTTLE = timedelta(minutes=30)

Mode = Literal["silent", "every", "throttle"]

_MON, _TUE, _WED, _THU, _FRI, _SAT, _SUN = range(7)


def mode_at(now: datetime) -> Mode:
    local = now.astimezone(BD_TZ)
    day, hour = local.weekday(), local.hour
    if (day == _THU and hour >= 19) or day == _FRI or (day == _SAT and hour < 20):
        return "silent"
    if day in (_SUN, _MON, _TUE, _WED, _THU) and 10 <= hour < 19:
        return "every"
    return "throttle"


class QuietGate:
    """Decides whether a push may go out under the schedule. Throttle state lives in memory: a
    restart forgets it, which costs at most one extra push per sender."""

    def __init__(self) -> None:
        self._last: dict[tuple[str, str], datetime] = {}

    def allow(self, to: str, sender: str, now: datetime) -> bool:
        mode = mode_at(now)
        if mode == "silent":
            return False
        if mode == "every":
            return True
        key = (to, sender)
        last = self._last.get(key)
        if last is not None and now - last < THROTTLE:
            return False
        self._last[key] = now
        if len(self._last) > 10_000:  # drop windows that have long expired
            self._last = {k: t for k, t in self._last.items() if now - t < THROTTLE}
        return True
