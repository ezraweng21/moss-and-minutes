const DAY_MS = 86_400_000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function dateKeyTimestamp(value: unknown) {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const timestamp = Date.UTC(year, month - 1, day);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  )
    return null;
  return timestamp;
}

function utcDayTimestamp(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function normalizeSessionId(value: unknown) {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value)) return '';
  const id = value.trim();
  return id.length <= 80 && /^[a-z0-9][a-z0-9:_-]*$/i.test(id) ? id : '';
}

/**
 * Accepts the local date from a just-completed browser timer. A one-day UTC
 * allowance covers every real-world timezone without accepting backdated rows.
 */
export function parseRecentDateKey(value: unknown, now = new Date()) {
  const timestamp = dateKeyTimestamp(value);
  if (timestamp === null) return '';
  return Math.abs(timestamp - utcDayTimestamp(now)) <= DAY_MS
    ? (value as string)
    : '';
}

/** Current streaks expire after a missed day; longest streak remains historical. */
export function currentStreakDays(
  lastSessionDate: unknown,
  storedStreak: unknown,
  now = new Date(),
) {
  const latest = dateKeyTimestamp(lastSessionDate);
  if (latest === null) return 0;
  const dayDifference = Math.round((utcDayTimestamp(now) - latest) / DAY_MS);
  if (dayDifference < -1 || dayDifference > 1) return 0;
  const streak = Number(storedStreak);
  return Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0;
}
