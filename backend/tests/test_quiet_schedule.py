from __future__ import annotations

from datetime import datetime, timedelta

from app.services.quiet_schedule import BD_TZ, QuietGate, mode_at


def bd(day: int, hour: int, minute: int = 0) -> datetime:
    """2026-12-13 is a Sunday; `day` counts from it (0 = Sun ... 6 = Sat)."""
    return datetime(2026, 12, 13 + day, hour, minute, tzinfo=BD_TZ)


def test_weekly_matrix() -> None:
    assert mode_at(bd(0, 9, 59)) == "throttle"  # Sun morning
    assert mode_at(bd(0, 10)) == "every"
    assert mode_at(bd(2, 18, 59)) == "every"
    assert mode_at(bd(2, 19)) == "throttle"  # Sun–Wed 19:00–19:59
    assert mode_at(bd(4, 9)) == "throttle"  # Wed night into Thu
    assert mode_at(bd(4, 18, 59)) == "every"
    assert mode_at(bd(4, 19)) == "silent"  # Thu 19:00
    assert mode_at(bd(5, 12)) == "silent"  # Fri
    assert mode_at(bd(6, 19, 59)) == "silent"  # Sat
    assert mode_at(bd(6, 20)) == "throttle"


def test_throttle_is_per_sender_without_catch_up() -> None:
    gate, t = QuietGate(), bd(0, 21)
    assert gate.allow("ME", "A", t)
    assert not gate.allow("ME", "A", t + timedelta(minutes=29))
    assert gate.allow("ME", "B", t + timedelta(minutes=5))  # other sender has its own window
    assert gate.allow("ME", "A", t + timedelta(minutes=30))
    assert not gate.allow("ME", "A", bd(5, 12))  # silent
