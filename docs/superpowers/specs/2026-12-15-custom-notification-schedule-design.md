# Custom notification schedule — design

## Intent
Replace the fixed, opt-in weekly quiet schedule with one each user sets for themselves in Settings.

## Rules
- A 7 × 3 grid: every weekday (Sun–Sat) has three slots, Bangladesh time (UTC+6). Revised after the first build: the user wants per-day settings.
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
- User doc: `notify_schedule: {sun..sat: {evening, night, day}}`. The old `quiet_schedule` boolean is dropped from the API.
- Defaults (builder's call): missing `notify_schedule` → old flag `quiet_schedule: true` maps to the old weekly plan; otherwise all `normal`.
- `quiet_schedule.py`: `slot_at(now)` → (day, slot); `QuietGate.allow(to, sender, now, schedule)` applies that cell's mode.
- `messaging.py`: reads the recipient's schedule instead of the boolean; always runs the gate.
- API: `GET /me` returns `notify_schedule`; `PATCH /me` accepts a full `notify_schedule` (all 7 days), values validated.
- Settings: editable matrix (days × slots); tapping a cell cycles Off → Throttle → Normal.

## Non-goals
Per-friend settings, user-chosen time zone or slot boundaries, changing notification text.

## Tests
Minimal: slot boundaries + gate modes; API validation of `notify_schedule`.
