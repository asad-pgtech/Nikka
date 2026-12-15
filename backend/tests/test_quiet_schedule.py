from __future__ import annotations

from datetime import datetime, timedelta

from app.services.quiet_schedule import ALL_NORMAL, BD_TZ, LEGACY_QUIET, QuietGate, schedule_for, slot_at


def bd(day: int, hour: int, minute: int = 0) -> datetime:
    """2026-12-13 is a Sunday; `day` counts from it (0 = Sun ... 6 = Sat)."""
    return datetime(2026, 12, 13 + day, hour, minute, tzinfo=BD_TZ)


def test_slot_boundaries() -> None:
    assert slot_at(bd(0, 0)) == ("sun", "night")
    assert slot_at(bd(0, 9, 59)) == ("sun", "night")
    assert slot_at(bd(0, 10)) == ("sun", "day")
    assert slot_at(bd(5, 18, 59)) == ("fri", "day")
    assert slot_at(bd(6, 19)) == ("sat", "evening")
    assert slot_at(bd(6, 23, 59)) == ("sat", "evening")


def test_modes_follow_day_and_slot() -> None:
    gate = QuietGate()
    sched = schedule_for({"notify_schedule": {"fri": {"evening": "off", "night": "normal", "day": "throttle"}}})
    assert not gate.allow("ME", "A", bd(5, 21), sched)  # Fri evening off
    assert gate.allow("ME", "A", bd(4, 21), sched)  # Thu evening normal (default)
    assert gate.allow("ME", "A", bd(4, 21, 1), sched)

    t = bd(5, 12)  # Fri day: throttle
    assert gate.allow("ME", "A", t, sched)
    assert not gate.allow("ME", "A", t + timedelta(minutes=29), sched)
    assert gate.allow("ME", "B", t + timedelta(minutes=5), sched)  # other sender has its own window
    assert gate.allow("ME", "A", t + timedelta(minutes=30), sched)


def test_legacy_defaults() -> None:
    assert schedule_for(None) == ALL_NORMAL
    assert schedule_for({"quiet_schedule": False}) == ALL_NORMAL
    assert schedule_for({"quiet_schedule": True}) == LEGACY_QUIET
    assert LEGACY_QUIET["fri"] == {"evening": "off", "night": "off", "day": "off"}
