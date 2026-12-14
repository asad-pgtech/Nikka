/**
 * Presencia HR API client for the locked-screen app. Calls go through our API's stateless relay
 * (`/api/presencia/*`) because Presencia's CORS list doesn't include this origin. The employee's
 * Presencia tokens are kept in plaintext IndexedDB meta: the decoy runs before unlock, and these
 * tokens grant only what the employee's own Presencia login does.
 */
import { getDb } from '@/lib/storage/db';

const META_KEY = 'presencia';
const BASE = '/api/presencia/';

export interface PresenciaSession {
  accessToken: string;
  refreshToken: string;
}

export type AttendanceMode = 'IP_BASED' | 'GEOLOCATION_BASED';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AttendanceRecord {
  id: number;
  attendanceDate: string; // yyyy-MM-dd
  checkInTime: string | null; // local yyyy-MM-ddTHH:mm:ss
  checkOutTime: string | null;
  status: string;
  statusDisplay?: string | null;
  lateReason?: string | null;
  earlyLeaveReason?: string | null;
}

export interface AttendanceSettings {
  standardCheckInTime: string | null;
  standardCheckOutTime: string | null;
  lateThresholdMinutes: number | null;
  earlyLeaveThresholdMinutes: number | null;
  attendanceMode: AttendanceMode | null;
}

export interface LeaveRequest {
  id: number;
  startDate: string;
  endDate: string;
  numberOfDays: number;
  leaveTypeName: string;
  status: LeaveStatus;
  reason: string | null;
  managerName?: string | null;
  managerComment?: string | null;
  requestDate?: string | null;
}

export interface LeaveBalance {
  leaveTypeSettingId: number;
  leaveTypeName: string;
  allowedDaysPerYear: number;
  approvedDaysThisYear: number;
  remainingDaysThisYear: number;
}

export interface LeaveType {
  id: number;
  name: string;
  allowedDaysPerYear: number;
  applyBeforeDays: number | null;
  active: boolean;
}

export interface Holiday {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  numberOfDays: number;
}

export interface Profile {
  employeeDetailDTO?: { name?: string; designation?: string; email?: string } | null;
}

export class PresenciaError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The stored login is gone or no longer valid; the UI should show the sign-in screen. */
export class SignedOutError extends PresenciaError {
  constructor() {
    super(401, 'Your session has ended. Please sign in again.');
  }
}

export async function loadSession(): Promise<PresenciaSession | null> {
  const v = await (await getDb()).get('meta', META_KEY);
  return v && typeof v === 'object' && 'accessToken' in v ? (v as PresenciaSession) : null;
}

async function saveSession(s: PresenciaSession | null): Promise<void> {
  const db = await getDb();
  if (s) await db.put('meta', { accessToken: s.accessToken, refreshToken: s.refreshToken }, META_KEY);
  else await db.delete('meta', META_KEY);
}

/** Presencia errors are plain text, JSON `{message}`, or our relay's `{detail:{message}}`. */
async function errorMessage(res: Response): Promise<string> {
  const text = (await res.text().catch(() => '')).trim();
  if (text.startsWith('{')) {
    try {
      const j = JSON.parse(text) as { message?: string; detail?: { message?: string } | string };
      const msg = j.message ?? (typeof j.detail === 'object' ? j.detail?.message : j.detail);
      if (msg) return msg;
    } catch {
      /* fall through */
    }
  }
  if (text && text.length < 300 && !text.startsWith('<')) return text;
  if (res.status >= 500) return 'Presencia is not responding. Try again shortly.';
  return `Request failed (${res.status}).`;
}

async function send(method: string, path: string, body?: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new PresenciaError(0, "You're offline. Check your connection and try again.");
  }
}

export async function login(email: string, password: string): Promise<void> {
  const res = await send('POST', 'login', { email: email.trim(), password });
  if (!res.ok) {
    throw new PresenciaError(res.status, res.status === 401 ? 'Invalid email or password.' : await errorMessage(res));
  }
  const data = (await res.json()) as PresenciaSession;
  await saveSession(data);
}

export async function logout(): Promise<void> {
  await saveSession(null);
}

let refreshing: Promise<PresenciaSession> | null = null;

function refresh(current: PresenciaSession): Promise<PresenciaSession> {
  refreshing ??= (async () => {
    try {
      const res = await send('POST', 'refresh', { refreshToken: current.refreshToken });
      if (res.status === 401 || res.status === 403) {
        await saveSession(null);
        throw new SignedOutError();
      }
      if (!res.ok) throw new PresenciaError(res.status, await errorMessage(res));
      const next = (await res.json()) as PresenciaSession;
      await saveSession(next);
      return next;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let session = await loadSession();
  if (!session) throw new SignedOutError();
  let res = await send(method, path, body, session.accessToken);
  if (res.status === 401) {
    session = await refresh(session);
    res = await send(method, path, body, session.accessToken);
    if (res.status === 401) {
      await saveSession(null);
      throw new SignedOutError();
    }
  }
  if (!res.ok) throw new PresenciaError(res.status, await errorMessage(res));
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export const presencia = {
  profile: () => call<Profile>('GET', 'profile'),
  settings: () => call<AttendanceSettings>('GET', 'employee/attendance/settings'),
  /** null when there is no record yet today (Presencia answers 404). */
  today: async () => {
    try {
      return await call<AttendanceRecord>('GET', 'employee/attendance/today');
    } catch (e) {
      if (e instanceof PresenciaError && e.status === 404) return null;
      throw e;
    }
  },
  history: (month: string) => call<AttendanceRecord[]>('GET', `employee/attendance/history?month=${month}`),
  checkIn: (lateReason?: string) =>
    call<AttendanceRecord>('POST', 'employee/attendance/check-in', { lateReason: lateReason || null }),
  checkOut: (earlyReason?: string) =>
    call<AttendanceRecord>('POST', 'employee/attendance/check-out', { earlyReason: earlyReason || null }),
  checkInGeo: (latitude: number, longitude: number, lateReason?: string) =>
    call<AttendanceRecord>('POST', 'employee/attendance/check-in/geo', {
      latitude,
      longitude,
      lateReason: lateReason || null,
    }),
  checkOutGeo: (latitude: number, longitude: number, earlyReason?: string) =>
    call<AttendanceRecord>('POST', 'employee/attendance/check-out/geo', {
      latitude,
      longitude,
      earlyReason: earlyReason || null,
    }),
  leaveRequests: () => call<LeaveRequest[]>('GET', 'employee/leave/requests'),
  leaveBalances: (year: number) => call<LeaveBalance[]>('GET', `employee/leave/balances?year=${year}`),
  leaveTypes: () => call<LeaveType[]>('GET', 'employee/leave/active-leave-types'),
  applyLeave: (input: {
    leaveTypeSettingId: number;
    startDate: string;
    endDate: string;
    numberOfDays: number;
    reason: string;
  }) => call<LeaveRequest>('POST', 'employee/leave/requests', input),
  holidays: (year: number) => call<Holiday[]>('GET', `employee/holidays?year=${year}`),
};
