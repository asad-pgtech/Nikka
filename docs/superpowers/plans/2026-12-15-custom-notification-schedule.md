# Custom Notification Schedule Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each user picks Off / Throttle / Normal for three daily slots; the server applies it to pushes.

**Architecture:** Per-user `notify_slots` on the user doc, read by `messaging._deliver` and applied by `QuietGate`. Settings screen edits it through `PATCH /api/me`.

**Tech Stack:** FastAPI + Pydantic + Mongo (backend), React + TypeScript PWA (frontend).

**Spec:** `docs/superpowers/specs/2026-12-15-custom-notification-schedule-design.md`

## Global Constraints
- Slots, Bangladesh time (`BD_TZ`, UTC+6): `evening` 19:00–23:59, `night` 00:00–09:59, `day` 10:00–18:59. Same every day.
- Modes: `"off" | "throttle" | "normal"`. Throttle = 30 min per (recipient, sender), unchanged.
- Notification text unchanged. Minimal tests (user preference).

## Review Focus
- Users with no `notify_slots` stored: derive from old `quiet_schedule` flag (true → evening/night throttle, day normal; else all normal). Test in Task 1.
- PATCH with a bad mode (`"loud"`) or missing slot key → 422. Test in Task 1.
- Slot boundaries 09:59/10:00, 18:59/19:00, 23:59/00:00. Test in Task 1.

---

### Task 1: Backend — per-user slots

**Files:**
- Modify: `backend/app/services/quiet_schedule.py`, `backend/app/services/messaging.py:152-220`, `backend/app/services/users.py:94`, `backend/app/schemas/api.py:55-70`
- Test: `backend/tests/test_quiet_schedule.py`, `backend/tests/test_registration_auth.py:64`

**Interfaces:**
- Produces: `Slot = Literal["evening","night","day"]`, `Mode = Literal["off","throttle","normal"]`, `NotifySlots` (Pydantic model, all three fields required, `extra="forbid"`), `slot_at(now) -> Slot`, `slots_for(user_doc | None) -> dict[Slot, Mode]`, `QuietGate.allow(to, sender, now, slots) -> bool`. API field `notify_slots` on `MeOut` (always present) and `MePatch` (optional).

- [ ] Step 1: Rewrite `test_quiet_schedule.py`: `test_slot_boundaries` (`slot_at` at 09:59→night, 10:00→day, 18:59→day, 19:00→evening, 23:59→evening, 00:00→night), `test_modes` (off → False; normal → always True; throttle → per-sender 30 min as old test), `test_legacy_defaults` (`slots_for({"quiet_schedule": True}) == {"evening":"throttle","night":"throttle","day":"normal"}`, `slots_for(None)` all normal, stored `notify_slots` wins).
- [ ] Step 2: Update `test_registration_auth.py` `/api/me` expectation to `"notify_slots": {"evening":"normal","night":"normal","day":"normal"}` (no `quiet_schedule`); add PATCH round-trip + 422 for `{"evening":"loud",...}` and for a missing key.
- [ ] Step 3: Run `cd backend && uv run pytest tests/test_quiet_schedule.py tests/test_registration_auth.py -q` — expect FAIL.
- [ ] Step 4: Implement. `messaging._send` reads `slots_for(await users.get(to))` (rename `_quiet_on` → `_slots`); `_deliver(doc, push, slots)` calls `self._quiet.allow(...)` when pushing. `users.me` returns `notify_slots: slots_for(doc)`; `update_me` stores `notify_slots` as a dict (`model_dump` already does).
- [ ] Step 5: Run full `uv run pytest -q` — expect PASS.
- [ ] Step 6: Commit `feat: per-user notification schedule on the server`.

### Task 2: Frontend — settings rows

**Files:**
- Modify: `frontend/src/lib/api/endpoints.ts:10,38`, `frontend/src/state/chat.ts:25`, `frontend/src/services/controller.ts:737,801-808`, `frontend/src/features/settings/SettingsScreen.tsx:392-460`, related CSS for `.schedule` if unused afterwards.

**Interfaces:**
- Consumes: API `notify_slots: {evening, night, day}` with `'off'|'throttle'|'normal'`.
- Produces: `me.notifySlots: NotifySlots`; `ctrl.updateProfile({ notifySlots })`.

- [ ] Step 1: Replace `quietSchedule` with `notifySlots` through endpoints/state/controller.
- [ ] Step 2: Replace `QuietScheduleRow` with `NotificationScheduleRow`: title "Notification schedule", hint "Bangladesh time. Throttle: at most one per sender every 30 minutes.", rows `7 PM – 12 AM` (evening), `12 AM – 10 AM` (night), `10 AM – 7 PM` (day), each a 3-button segmented control Off / Throttle / Normal; changing one sends the full object; error shown as today.
- [ ] Step 3: Run `cd frontend && npx tsc -b && npx vitest run` — expect PASS.
- [ ] Step 4: Commit `feat: notification schedule settings`.

### Task 3: Docs
- [ ] Update any `quiet_schedule` mentions in `docs/ARCHITECTURE.md` / `docs/PROTOCOL.md` / README; commit `docs: notification schedule`.
