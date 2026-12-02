/** Date helpers. Presencia sends local dates (`yyyy-MM-dd`) and local date-times without a zone. */

const pad = (n: number) => String(n).padStart(2, '0');

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(year: number, month: number): string {
  return `${year}-${pad(month + 1)}`;
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Every date from start to end inclusive (capped to guard against bad data). */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  const d = parseIso(start);
  const last = parseIso(end || start);
  while (d <= last && out.length < 370) {
    out.push(isoDate(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export function daysInclusive(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  return eachDay(start, end).length;
}

/** "2026-12-02T09:05:00" -> "9:05 AM" without any timezone conversion. */
export function fmtTime(localDateTime: string | null | undefined): string {
  if (!localDateTime) return '—';
  const m = /T?(\d{2}):(\d{2})/.exec(localDateTime.includes('T') ? localDateTime.split('T')[1] : localDateTime);
  if (!m) return '—';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseIso(iso).toLocaleDateString(undefined, opts);
}

export function fmtRange(start: string, end: string): string {
  return start === end ? fmtDate(start) : `${fmtDate(start)} – ${fmtDate(end)}`;
}

export function monthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}
