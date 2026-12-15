# Custom notification schedule — design

## Intent
Replace the fixed, opt-in weekly quiet schedule with one each user sets for themselves in Settings.

## Rules
- Three daily slots, Bangladesh time (UTC+6), the same every day (no weekday/weekend differences):
  - evening 19:00–24:00, night 00:00–10:00, day 10:00–19:00.
- Each slot is one of:
  - `off`: no push.
  - `throttle`: at most one push per sender every 30 minutes, as today (in-memory, no catch-up push).
  - `normal`: one push per message.
- Notification text stays as today (`frontend/src/lib/notify/reminder.ts`, phone clock).

## Approaches
- **Server-side per-user slots (picked).** The server already decides whether a push goes out and owns the throttle state.
- Client-side filtering in the service worker: rejected; iOS requires every push to show a notification, so the server must not send it.

## Design
- User doc: `notify_slots: {evening, night, day}`. The old `quiet_schedule` boolean is dropped from the API.
- Defaults (builder's call): missing `notify_slots` → derived from the old flag: `quiet_schedule: true` → evening/night `throttle`, day `normal`; otherwise all `normal` (same behavior each user has today).
- `quiet_schedule.py`: `slot_at(now)` → slot name; `QuietGate.allow(to, sender, now, slots)` applies the slot's mode.
- `messaging.py`: reads the recipient's slots instead of the boolean; always runs the gate.
- API: `GET /me` returns `notify_slots`; `PATCH /me` accepts a full `notify_slots` object, values validated.
- Settings: three rows, each a segmented control Off / Throttle / Normal, replacing the toggle and read-only matrix.

## Non-goals
Per-weekday settings, per-friend settings, user-chosen time zone or slot boundaries, changing notification text.

## Tests
Minimal: slot boundaries + gate modes; API validation of `notify_slots`.
