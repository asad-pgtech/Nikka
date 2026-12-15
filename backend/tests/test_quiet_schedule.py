from __future__ import annotations

from datetime import datetime, timedelta

from app.services.quiet_schedule import BD_TZ, QuietGate, slot_at, slots_for


def bd(hour: int, minute: int = 0, day: int = 13) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=BD_TZ)


ALL = {"evening": "normal", "night": "normal", "day": "normal"}


def test_slot_boundaries() -> None:
    assert slot_at(bd(0)) == "night"
    assert slot_at(bd(9, 59)) == "night"
    assert slot_at(bd(10)) == "day"
    assert slot_at(bd(18, 59)) == "day"
    assert slot_at(bd(19)) == "evening"
    assert slot_at(bd(23, 59)) == "evening"


def test_modes() -> None:
    gate, t = QuietGate(), bd(21)
    off = {**ALL, "evening": "off"}
    assert not gate.allow("ME", "A", t, off)
    assert gate.allow("ME", "A", t, ALL)
    assert gate.allow("ME", "A", t + timedelta(minutes=1), ALL)  # normal: every message

    throttle = {**ALL, "evening": "throttle"}
    assert gate.allow("ME", "A", t, throttle)
    assert not gate.allow("ME", "A", t + timedelta(minutes=29), throttle)
    assert gate.allow("ME", "B", t + timedelta(minutes=5), throttle)  # other sender has its own window
    assert gate.allow("ME", "A", t + timedelta(minutes=30), throttle)


def test_legacy_defaults() -> None:
    assert slots_for(None) == ALL
    assert slots_for({"quiet_schedule": False}) == ALL
    assert slots_for({"quiet_schedule": True}) == {"evening": "throttle", "night": "throttle", "day": "normal"}
    stored = {"evening": "off", "night": "off", "day": "throttle"}
    assert slots_for({"quiet_schedule": True, "notify_slots": stored}) == stored
