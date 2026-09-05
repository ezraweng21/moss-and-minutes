import { BIOME_ATLAS, type BiomeId } from './world-config';

export type FocusRange = 7 | 30 | 365;

export type FocusActivityDay = {
  date_key: string;
  sessions: number;
  minutes: number;
};

export type FocusHistorySession = {
  id: string;
  biome: BiomeId;
  task_title: string | null;
  town_summary: string | null;
  date_key: string;
  focus_minutes: number;
  xp_earned: number;
  completed_at: string;
};

export type FocusGoals = {
  dailyMinutes: number;
  weeklyMinutes: number;
};

export const DEFAULT_FOCUS_GOALS: FocusGoals = {
  dailyMinutes: 25,
  weeklyMinutes: 100,
};

const BIOME_IDS = new Set(BIOME_ATLAS.map(({ id }) => id));

function clampInteger(value: unknown, minimum: number, maximum: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return minimum;
  return Math.min(maximum, Math.max(minimum, Math.round(parsed)));
}

function dateFromKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function keyFromDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shiftDateKey(dateKey: string, days: number) {
  const date = dateFromKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return keyFromDate(date);
}

export function normalizeFocusGoals(value: unknown): FocusGoals {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return DEFAULT_FOCUS_GOALS;
  }
  const candidate = value as Record<string, unknown>;
  return {
    dailyMinutes: clampInteger(candidate.dailyMinutes, 5, 360),
    weeklyMinutes: clampInteger(candidate.weeklyMinutes, 25, 2_520),
  };
}

export function activityInRange(
  activity: FocusActivityDay[],
  range: FocusRange,
  endDateKey: string,
) {
  const firstDateKey = shiftDateKey(endDateKey, -(range - 1));
  return activity.filter(
    (day) => day.date_key >= firstDateKey && day.date_key <= endDateKey,
  );
}

export function summarizeFocusRange(
  activity: FocusActivityDay[],
  range: FocusRange,
  endDateKey: string,
) {
  const current = activityInRange(activity, range, endDateKey);
  const previousEnd = shiftDateKey(endDateKey, -range);
  const previous = activityInRange(activity, range, previousEnd);
  const minutes = current.reduce((total, day) => total + day.minutes, 0);
  const sessions = current.reduce((total, day) => total + day.sessions, 0);
  const previousMinutes = previous.reduce(
    (total, day) => total + day.minutes,
    0,
  );
  const trendPercent =
    previousMinutes === 0
      ? null
      : Math.round(((minutes - previousMinutes) / previousMinutes) * 100);
  const bestDay = current.reduce<FocusActivityDay | null>(
    (best, day) => (!best || day.minutes > best.minutes ? day : best),
    null,
  );
  return {
    activeDays: current.filter((day) => day.minutes > 0).length,
    averageMinutesPerSession:
      sessions > 0 ? Math.round((minutes / sessions) * 10) / 10 : 0,
    bestDay,
    minutes,
    previousMinutes,
    sessions,
    trendPercent,
  };
}

export type FocusChartPoint = {
  endDateKey: string;
  label: string;
  minutes: number;
  sessions: number;
};

export function buildFocusChart(
  activity: FocusActivityDay[],
  range: FocusRange,
  endDateKey: string,
): FocusChartPoint[] {
  const bucketCount = range === 7 ? 7 : range === 30 ? 15 : 12;
  const bucketSize = Math.ceil(range / bucketCount);
  const byDate = new Map(activity.map((day) => [day.date_key, day]));
  const points: FocusChartPoint[] = [];
  const firstDateKey = shiftDateKey(endDateKey, -(range - 1));

  for (let offset = 0; offset < range; offset += bucketSize) {
    let minutes = 0;
    let sessions = 0;
    const bucketEndOffset = Math.min(range - 1, offset + bucketSize - 1);
    for (let dayOffset = offset; dayOffset <= bucketEndOffset; dayOffset += 1) {
      const day = byDate.get(shiftDateKey(firstDateKey, dayOffset));
      minutes += day?.minutes ?? 0;
      sessions += day?.sessions ?? 0;
    }
    const bucketEnd = shiftDateKey(firstDateKey, bucketEndOffset);
    const formatted = dateFromKey(bucketEnd).toLocaleDateString(undefined, {
      month: 'short',
      day: range === 365 ? undefined : 'numeric',
    });
    points.push({
      endDateKey: bucketEnd,
      label: formatted,
      minutes,
      sessions,
    });
  }
  return points;
}

export function filterFocusHistory(
  sessions: FocusHistorySession[],
  options: { biome: BiomeId | 'all'; query: string },
) {
  const query = options.query.trim().toLocaleLowerCase();
  return sessions.filter((session) => {
    if (options.biome !== 'all' && session.biome !== options.biome)
      return false;
    if (!query) return true;
    const biomeName = BIOME_ATLAS.find(({ id }) => id === session.biome)?.name;
    return [
      session.task_title,
      session.town_summary,
      biomeName,
      session.date_key,
    ].some((value) => value?.toLocaleLowerCase().includes(query));
  });
}

function escapeCsvCell(value: string | number | null) {
  let text = value === null ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function focusHistoryCsv(sessions: FocusHistorySession[]) {
  const header = [
    'completed_at',
    'date',
    'biome',
    'focus_minutes',
    'xp_earned',
    'intention',
    'town_result',
  ];
  return [
    header.map(escapeCsvCell).join(','),
    ...sessions.map((session) =>
      [
        session.completed_at,
        session.date_key,
        session.biome,
        session.focus_minutes,
        session.xp_earned,
        session.task_title,
        session.town_summary,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ].join('\n');
}

export function isBiomeFilter(value: string): value is BiomeId | 'all' {
  return value === 'all' || BIOME_IDS.has(value as BiomeId);
}
