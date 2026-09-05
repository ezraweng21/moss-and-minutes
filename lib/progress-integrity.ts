const DAY_MS = 86_400_000;
const MAX_COMPLETION_AGE_MS = DAY_MS * 365 * 10;
const MAX_COMPLETION_FUTURE_MS = 5 * 60 * 1000;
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

/**
 * Accepts an actual browser completion timestamp for durable offline retries.
 * It may be historical, but never more than ten years old or five minutes in
 * the future relative to the receiving server.
 */
export function parseHistoricalCompletion(value: unknown, now = new Date()) {
  if (typeof value !== 'string' || value.length > 40) return '';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const age = now.getTime() - timestamp;
  if (age < -MAX_COMPLETION_FUTURE_MS || age > MAX_COMPLETION_AGE_MS) return '';
  return new Date(timestamp).toISOString();
}

/** A local calendar date can differ from its completion's UTC day by one day. */
export function parseCompletionDateKey(value: unknown, completedAt: string) {
  const timestamp = dateKeyTimestamp(value);
  const completionTimestamp = Date.parse(completedAt);
  if (timestamp === null || !Number.isFinite(completionTimestamp)) return '';
  return Math.abs(timestamp - utcDayTimestamp(new Date(completionTimestamp))) <=
    DAY_MS
    ? (value as string)
    : '';
}

/** Recovers legacy queued sessions that predate explicit completedAt fields. */
export function completionMetadata(
  dateKeyValue: unknown,
  completedAtValue: unknown,
  now = new Date(),
) {
  if (completedAtValue !== undefined) {
    const completedAt = parseHistoricalCompletion(completedAtValue, now);
    const dateKey = completedAt
      ? parseCompletionDateKey(dateKeyValue, completedAt)
      : '';
    return dateKey && completedAt ? { dateKey, completedAt } : null;
  }
  const timestamp = dateKeyTimestamp(dateKeyValue);
  if (timestamp === null) return null;
  const completedAt = parseHistoricalCompletion(
    new Date(timestamp + 12 * 60 * 60 * 1000).toISOString(),
    now,
  );
  return completedAt ? { dateKey: dateKeyValue as string, completedAt } : null;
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
