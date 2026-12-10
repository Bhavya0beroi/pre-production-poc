'use strict';

/** @file Node entry — logic must match src/lib/shootDays.ts */

const MONTHS = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};

/**
 * Parse YYYY-MM-DD as calendar date (local), not UTC midnight.
 * @returns {{ y: number, mo: number, d: number } | null}
 */
function parseIsoDateOnly(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, mo, d };
}

function toIso({ y, mo, d }) {
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Inclusive day count: same start/end → 1; Dec 11–Dec 18 → 8.
 * @param {string} startIso YYYY-MM-DD
 * @param {string} endIso YYYY-MM-DD
 */
function inclusiveDaysFromIso(startIso, endIso) {
  const start = parseIsoDateOnly(startIso);
  const end = parseIsoDateOnly(endIso);
  if (!start || !end) return 1;
  const startMs = new Date(start.y, start.mo - 1, start.d).getTime();
  const endMs = new Date(end.y, end.mo - 1, end.d).getTime();
  const diffDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
  return Math.max(1, diffDays + 1);
}

function defaultYearForShoot(shoot) {
  if (shoot?.createdAt) {
    const d = shoot.createdAt instanceof Date ? shoot.createdAt : new Date(shoot.createdAt);
    if (!Number.isNaN(d.getTime())) return d.getFullYear();
  }
  if (shoot?.created_at) {
    const d = new Date(shoot.created_at);
    if (!Number.isNaN(d.getTime())) return d.getFullYear();
  }
  return new Date().getFullYear();
}

/** @param {string} token e.g. "Dec 11" or legacy "Oct 12-13" (uses end day only) */
function parseUsMonthDayToken(token, defaultYear) {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length < 2) return null;
  const mo = MONTHS[parts[0]];
  if (!mo) return null;
  let dayPart = parts[1];
  if (parts.length > 2 && parts[1] === '-' && parts[2]) {
    dayPart = parts[2];
  }
  if (dayPart.includes('-')) {
    const [, endDay] = dayPart.split('-');
    dayPart = endDay;
  }
  const d = Number(dayPart);
  if (!Number.isFinite(d)) return null;
  return { y: defaultYear, mo, d };
}

/**
 * Parse display `date` field e.g. "Dec 11 - Dec 18" or "Dec 11".
 * @returns {{ start: string, end: string } | null} ISO dates
 */
function isoRangeFromDisplayDate(dateStr, defaultYear) {
  if (!dateStr || typeof dateStr !== 'string') return null;

  if (dateStr.includes(' - ')) {
    const [left, right] = dateStr.split(' - ').map((s) => s.trim());
    const startParts = parseUsMonthDayToken(left, defaultYear);
    const endParts = parseUsMonthDayToken(right, defaultYear);
    if (startParts && endParts) {
      return { start: toIso(startParts), end: toIso(endParts) };
    }
  }

  const single = parseUsMonthDayToken(dateStr, defaultYear);
  if (single) {
    const iso = toIso(single);
    return { start: iso, end: iso };
  }

  return null;
}

function isoRangeFromDuration(duration) {
  if (!duration || typeof duration !== 'string') return null;
  const m = /^(\d+)\s*Days?$/i.exec(duration.trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < 1) return null;
  return { dayCountOnly: n };
}

function getStoredDateRange(shoot) {
  if (!shoot || typeof shoot !== 'object') return null;
  const dr = shoot.dateRange || shoot.requestor?.dateRange;
  if (dr?.start && dr?.end) return { start: dr.start, end: dr.end };
  return null;
}

/**
 * @param {object} shoot Shoot row or partial ({ date, duration, dateRange, requestor, createdAt })
 */
function getShootDayCount(shoot) {
  const stored = getStoredDateRange(shoot);
  if (stored) return inclusiveDaysFromIso(stored.start, stored.end);

  const year = defaultYearForShoot(shoot);
  const fromDisplay = isoRangeFromDisplayDate(shoot?.date, year);
  if (fromDisplay) return inclusiveDaysFromIso(fromDisplay.start, fromDisplay.end);

  const fromDuration = isoRangeFromDuration(shoot?.duration);
  if (fromDuration?.dayCountOnly) return fromDuration.dayCountOnly;

  return 1;
}

function formatShootDateLabel(startIso, endIso) {
  const start = parseIsoDateOnly(startIso);
  const end = parseIsoDateOnly(endIso);
  if (!start || !end) return '';
  const fmt = { month: 'short', day: 'numeric' };
  const left = new Date(start.y, start.mo - 1, start.d).toLocaleDateString('en-US', fmt);
  const right = new Date(end.y, end.mo - 1, end.d).toLocaleDateString('en-US', fmt);
  return left === right ? left : `${left} - ${right}`;
}

module.exports = {
  parseIsoDateOnly,
  inclusiveDaysFromIso,
  getShootDayCount,
  getStoredDateRange,
  isoRangeFromDisplayDate,
  formatShootDateLabel,
};