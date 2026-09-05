import { BIOME_ATLAS, type BiomeId } from './world-config';

export type GuestBiomeProgress = {
  details: number;
  minutes: number;
  sessions: number;
};

export type GuestProfile = {
  xp: number;
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  streakDays: number;
  longestStreak: number;
  totalSessions: number;
  totalMinutes: number;
  totalDetails: number;
  secretsFound: string[];
  unlockedDetails: number;
  chapter: number;
};

export type GuestActivityDay = {
  date_key: string;
  sessions: number;
  minutes: number;
};

export type GuestRecentSession = {
  id: string;
  biome: BiomeId;
  task_title: string | null;
  town_summary: string | null;
  date_key: string;
  focus_minutes: number;
  xp_earned: number;
  completed_at: string;
};

export type GuestProgressState = {
  version: 1;
  profile: GuestProfile;
  activity: GuestActivityDay[];
  biomes: Record<BiomeId, GuestBiomeProgress>;
  recent: GuestRecentSession[];
  recentSessionIds: string[];
};

export type GuestSessionInput = {
  sessionId: string;
  biome: BiomeId;
  dateKey: string;
  durationSeconds: number;
  detailsBuilt?: number;
  completedAt?: Date | string;
  taskTitle?: string;
  townSummary?: string;
};

export type GuestProgressAdvanceResult = {
  state: GuestProgressState;
  duplicate: boolean;
  xpEarned: number;
};

const BIOME_IDS = BIOME_ATLAS.map(({ id }) => id);
const BIOME_ID_SET = new Set<string>(BIOME_IDS);
const MAX_COUNT = 100_000;
const MAX_MINUTES = 10_000_000;
const MAX_XP = 100_000_000;
const MAX_DETAILS = 10_000_000;
const ACTIVITY_CAP = 370;
const RECENT_CAP = 60;
const RECENT_SESSION_ID_CAP = 256;
const SECRET_CAP = 32;

function clampInteger(value: unknown, minimum: number, maximum: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return minimum;
  return Math.min(maximum, Math.max(minimum, Math.round(number)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isBiomeId(value: unknown): value is BiomeId {
  return typeof value === 'string' && BIOME_ID_SET.has(value);
}

function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return (
    Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === value
  );
}

function safeDate(value: Date | string | undefined) {
  const date =
    value instanceof Date ? new Date(value) : new Date(value ?? Date.now());
  return Number.isFinite(date.getTime()) ? date : new Date();
}

function safeText(value: unknown, limit: number) {
  if (typeof value !== 'string') return null;
  const clean = value
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? clean.slice(0, limit) : null;
}

function normalizeSessionId(value: unknown) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return id.length > 0 && id.length <= 80 && /^[a-z0-9][a-z0-9:_-]*$/i.test(id)
    ? id
    : null;
}

export function levelFromGuestXp(xp: number) {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 400)) + 1;
}

function xpFloorForLevel(level: number) {
  return Math.pow(Math.max(0, level - 1), 2) * 400;
}

function titleForLevel(level: number) {
  const titles = [
    'Hill Scout',
    'Pathmaker',
    'Garden Tender',
    'Cottage Keeper',
    'Valley Architect',
    'Lantern Warden',
    'Storybook Builder',
    'Moss Master',
    'Timekeeper',
    'Worldsmith',
  ];
  return titles[Math.min(level, titles.length) - 1] ?? 'Worldsmith';
}

function createProfile(
  xp: number,
  totals: { sessions: number; minutes: number; details: number },
  streaks: { current: number; longest: number },
  secretsFound: string[],
): GuestProfile {
  const level = levelFromGuestXp(xp);
  const currentFloor = xpFloorForLevel(level);
  const nextFloor = xpFloorForLevel(level + 1);
  return {
    xp,
    level,
    title: titleForLevel(level),
    xpIntoLevel: xp - currentFloor,
    xpForNextLevel: nextFloor - currentFloor,
    streakDays: streaks.current,
    longestStreak: streaks.longest,
    totalSessions: totals.sessions,
    totalMinutes: totals.minutes,
    totalDetails: totals.details,
    secretsFound,
    unlockedDetails: Math.min(
      96,
      8 + (level - 1) * 6 + Math.floor(totals.sessions / 3),
    ),
    chapter: Math.floor((level - 1) / 3) + 1,
  };
}

export function emptyGuestBiomeProgress(): Record<BiomeId, GuestBiomeProgress> {
  return Object.fromEntries(
    BIOME_IDS.map((biome) => [biome, { details: 0, minutes: 0, sessions: 0 }]),
  ) as Record<BiomeId, GuestBiomeProgress>;
}

function normalizeBiomes(value: unknown) {
  const source = isRecord(value) ? value : {};
  const biomes = emptyGuestBiomeProgress();
  for (const biome of BIOME_IDS) {
    const item = isRecord(source[biome]) ? source[biome] : {};
    biomes[biome] = {
      sessions: clampInteger(item.sessions, 0, MAX_COUNT),
      minutes: clampInteger(item.minutes, 0, MAX_MINUTES),
      details: clampInteger(item.details, 0, MAX_DETAILS),
    };
  }
  return biomes;
}

function normalizeActivity(value: unknown) {
  if (!Array.isArray(value)) return [];
  const byDate = new Map<string, GuestActivityDay>();
  for (const candidate of value) {
    if (!isRecord(candidate) || !isDateKey(candidate.date_key)) continue;
    const current = byDate.get(candidate.date_key);
    const sessions = clampInteger(candidate.sessions, 0, MAX_COUNT);
    const minutes = clampInteger(candidate.minutes, 0, MAX_MINUTES);
    byDate.set(candidate.date_key, {
      date_key: candidate.date_key,
      sessions: Math.max(current?.sessions ?? 0, sessions),
      minutes: Math.max(current?.minutes ?? 0, minutes),
    });
  }
  return [...byDate.values()]
    .sort((first, second) => first.date_key.localeCompare(second.date_key))
    .slice(-ACTIVITY_CAP);
}

function normalizeSecrets(value: unknown) {
  if (!Array.isArray(value)) return [];
  const found = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || id.length > 40 || !/^[a-z0-9_-]+$/i.test(id)) continue;
    found.add(id);
    if (found.size >= SECRET_CAP) break;
  }
  return [...found];
}

function normalizeRecent(value: unknown) {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const recent: GuestRecentSession[] = [];
  for (const candidate of value) {
    if (!isRecord(candidate)) continue;
    const id = normalizeSessionId(candidate.id);
    if (!id || seen.has(id) || !isBiomeId(candidate.biome)) continue;
    const completedAt = safeDate(
      typeof candidate.completed_at === 'string'
        ? candidate.completed_at
        : undefined,
    ).toISOString();
    const dateKey = isDateKey(candidate.date_key)
      ? candidate.date_key
      : completedAt.slice(0, 10);
    seen.add(id);
    recent.push({
      id,
      biome: candidate.biome,
      task_title: safeText(candidate.task_title, 100),
      town_summary: safeText(candidate.town_summary, 240),
      date_key: dateKey,
      focus_minutes: clampInteger(candidate.focus_minutes, 1, 180),
      xp_earned: clampInteger(candidate.xp_earned, 0, 1_600),
      completed_at: completedAt,
    });
    if (recent.length >= RECENT_CAP) break;
  }
  return recent.sort((first, second) =>
    second.completed_at.localeCompare(first.completed_at),
  );
}

function normalizeRecentSessionIds(
  value: unknown,
  recent: GuestRecentSession[],
) {
  const candidates = Array.isArray(value) ? value : [];
  const ids = [...candidates, ...recent.map(({ id }) => id).reverse()];
  const seen = new Set<string>();
  const oldestFirst: string[] = [];
  for (const candidate of ids) {
    const id = normalizeSessionId(candidate);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    oldestFirst.push(id);
  }
  return oldestFirst.slice(-RECENT_SESSION_ID_CAP);
}

function streaksFromActivity(activity: GuestActivityDay[]) {
  const days = activity
    .filter(({ sessions }) => sessions > 0)
    .map(({ date_key }) => date_key)
    .sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of days) {
    const gap = previous
      ? Math.round(
          (Date.parse(`${day}T00:00:00Z`) -
            Date.parse(`${previous}T00:00:00Z`)) /
            86_400_000,
        )
      : null;
    run = gap === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const latest = days.at(-1);
  if (!latest) return { current: 0, longest };
  const today = new Date();
  const localToday = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const latestDay = Date.parse(`${latest}T00:00:00Z`);
  const dayDifference = Math.round((localToday - latestDay) / 86_400_000);
  return {
    current: dayDifference >= -1 && dayDifference <= 1 ? run : 0,
    longest,
  };
}

function totalsFromBiomes(biomes: Record<BiomeId, GuestBiomeProgress>) {
  return BIOME_IDS.reduce(
    (total, biome) => ({
      sessions: total.sessions + biomes[biome].sessions,
      minutes: total.minutes + biomes[biome].minutes,
      details: total.details + biomes[biome].details,
    }),
    { sessions: 0, minutes: 0, details: 0 },
  );
}

export function createDefaultGuestProgressState(): GuestProgressState {
  const biomes = emptyGuestBiomeProgress();
  return {
    version: 1,
    profile: createProfile(
      0,
      { sessions: 0, minutes: 0, details: 0 },
      { current: 0, longest: 0 },
      [],
    ),
    activity: [],
    biomes,
    recent: [],
    recentSessionIds: [],
  };
}

export function normalizeGuestProgressState(
  value: unknown,
  legacyBiomes?: unknown,
): GuestProgressState {
  const candidate = isRecord(value) ? value : {};
  const biomes = normalizeBiomes(
    isRecord(candidate.biomes) ? candidate.biomes : legacyBiomes,
  );
  const totals = totalsFromBiomes(biomes);
  const activity = normalizeActivity(candidate.activity);
  const recent = normalizeRecent(candidate.recent);
  const rawProfile = isRecord(candidate.profile) ? candidate.profile : {};
  const secretsFound = normalizeSecrets(rawProfile.secretsFound);
  const migratedXp = totals.minutes * 12 + totals.sessions * 50;
  const xp = Math.max(
    Math.min(MAX_XP, migratedXp),
    clampInteger(rawProfile.xp ?? migratedXp, 0, MAX_XP),
  );
  const activityStreaks = streaksFromActivity(activity);
  const longestStreak = Math.max(
    activityStreaks.longest,
    clampInteger(rawProfile.longestStreak, 0, MAX_COUNT),
  );
  return {
    version: 1,
    profile: createProfile(
      xp,
      totals,
      {
        current: activityStreaks.current,
        longest: longestStreak,
      },
      secretsFound,
    ),
    activity,
    biomes,
    recent,
    recentSessionIds: normalizeRecentSessionIds(
      candidate.recentSessionIds,
      recent,
    ),
  };
}

/**
 * Combines independent guest-browser snapshots without mutating either input.
 * A server can store one latest snapshot per browser source, then recompute this
 * aggregate safely whenever that source retries or sends a newer revision.
 */
export function mergeGuestProgressStates(
  values: readonly unknown[],
): GuestProgressState {
  if (values.length === 0) return createDefaultGuestProgressState();
  const states = values.map((value) => normalizeGuestProgressState(value));
  const biomes = emptyGuestBiomeProgress();
  const activityByDate = new Map<string, GuestActivityDay>();
  const secretsFound = new Set<string>();
  const recentById = new Map<string, GuestRecentSession>();
  const recentSessionIds: string[] = [];
  let xp = 0;
  let longestStreak = 0;

  for (const state of states) {
    xp = Math.min(MAX_XP, xp + state.profile.xp);
    longestStreak = Math.max(longestStreak, state.profile.longestStreak);
    for (const biome of BIOME_IDS) {
      biomes[biome] = {
        sessions: clampInteger(
          biomes[biome].sessions + state.biomes[biome].sessions,
          0,
          MAX_COUNT,
        ),
        minutes: clampInteger(
          biomes[biome].minutes + state.biomes[biome].minutes,
          0,
          MAX_MINUTES,
        ),
        details: clampInteger(
          biomes[biome].details + state.biomes[biome].details,
          0,
          MAX_DETAILS,
        ),
      };
    }
    for (const day of state.activity) {
      const current = activityByDate.get(day.date_key);
      activityByDate.set(day.date_key, {
        date_key: day.date_key,
        sessions: clampInteger(
          (current?.sessions ?? 0) + day.sessions,
          0,
          MAX_COUNT,
        ),
        minutes: clampInteger(
          (current?.minutes ?? 0) + day.minutes,
          0,
          MAX_MINUTES,
        ),
      });
    }
    for (const secretId of state.profile.secretsFound) {
      if (secretsFound.size < SECRET_CAP) secretsFound.add(secretId);
    }
    for (const recent of state.recent) {
      const current = recentById.get(recent.id);
      if (!current || recent.completed_at > current.completed_at) {
        recentById.set(recent.id, recent);
      }
    }
    for (const sessionId of state.recentSessionIds) {
      const currentIndex = recentSessionIds.indexOf(sessionId);
      if (currentIndex >= 0) recentSessionIds.splice(currentIndex, 1);
      recentSessionIds.push(sessionId);
    }
  }

  const activity = [...activityByDate.values()]
    .sort((left, right) => left.date_key.localeCompare(right.date_key))
    .slice(-ACTIVITY_CAP);
  const totals = totalsFromBiomes(biomes);
  const streaks = streaksFromActivity(activity);
  return {
    version: 1,
    profile: createProfile(
      xp,
      totals,
      {
        current: streaks.current,
        longest: Math.max(longestStreak, streaks.longest),
      },
      [...secretsFound],
    ),
    activity,
    biomes,
    recent: [...recentById.values()]
      .sort((left, right) =>
        right.completed_at.localeCompare(left.completed_at),
      )
      .slice(0, RECENT_CAP),
    recentSessionIds: recentSessionIds.slice(-RECENT_SESSION_ID_CAP),
  };
}

export function advanceGuestProgressAfterSession(
  value: GuestProgressState,
  input: GuestSessionInput,
): GuestProgressAdvanceResult {
  const state = normalizeGuestProgressState(value);
  const sessionId = normalizeSessionId(input.sessionId);
  if (!sessionId) return { state, duplicate: true, xpEarned: 0 };
  if (state.recentSessionIds.includes(sessionId))
    return { state, duplicate: true, xpEarned: 0 };
  const biome = isBiomeId(input.biome) ? input.biome : 'meadow';
  const durationSeconds = clampInteger(input.durationSeconds, 60, 10_800);
  const focusMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const detailsBuilt = clampInteger(input.detailsBuilt ?? 24, 1, 240);
  const xpEarned = Math.min(1_600, focusMinutes * 12 + 50);
  const completedAt = safeDate(input.completedAt).toISOString();
  const dateKey = isDateKey(input.dateKey)
    ? input.dateKey
    : completedAt.slice(0, 10);

  const biomes = {
    ...state.biomes,
    [biome]: {
      sessions: state.biomes[biome].sessions + 1,
      minutes: state.biomes[biome].minutes + focusMinutes,
      details: state.biomes[biome].details + detailsBuilt,
    },
  };
  const currentActivity = state.activity.find(
    (day) => day.date_key === dateKey,
  );
  const activity = [
    ...state.activity.filter((day) => day.date_key !== dateKey),
    {
      date_key: dateKey,
      sessions: (currentActivity?.sessions ?? 0) + 1,
      minutes: (currentActivity?.minutes ?? 0) + focusMinutes,
    },
  ]
    .sort((first, second) => first.date_key.localeCompare(second.date_key))
    .slice(-ACTIVITY_CAP);
  const totals = totalsFromBiomes(biomes);
  const streaks = streaksFromActivity(activity);
  const profile = createProfile(
    Math.min(MAX_XP, state.profile.xp + xpEarned),
    totals,
    {
      current: streaks.current,
      longest: Math.max(state.profile.longestStreak, streaks.longest),
    },
    state.profile.secretsFound,
  );
  const recentSession: GuestRecentSession = {
    id: sessionId,
    biome,
    task_title: safeText(input.taskTitle, 100),
    town_summary: safeText(input.townSummary, 240),
    date_key: dateKey,
    focus_minutes: focusMinutes,
    xp_earned: xpEarned,
    completed_at: completedAt,
  };
  return {
    duplicate: false,
    xpEarned,
    state: {
      version: 1,
      profile,
      activity,
      biomes,
      recent: [
        recentSession,
        ...state.recent.filter(({ id }) => id !== sessionId),
      ].slice(0, RECENT_CAP),
      recentSessionIds: [
        ...state.recentSessionIds.filter((id) => id !== sessionId),
        sessionId,
      ].slice(-RECENT_SESSION_ID_CAP),
    },
  };
}

export function recordGuestSecret(value: GuestProgressState, secretId: string) {
  const state = normalizeGuestProgressState(value);
  const id = safeText(secretId, 40)?.replace(/[^a-z0-9_-]/gi, '') ?? '';
  if (!id || state.profile.secretsFound.includes(id))
    return { state, awarded: false, xpEarned: 0 };
  const secretsFound = [...state.profile.secretsFound, id].slice(-SECRET_CAP);
  const profile = createProfile(
    Math.min(MAX_XP, state.profile.xp + 15),
    {
      sessions: state.profile.totalSessions,
      minutes: state.profile.totalMinutes,
      details: state.profile.totalDetails,
    },
    {
      current: state.profile.streakDays,
      longest: state.profile.longestStreak,
    },
    secretsFound,
  );
  return {
    state: { ...state, profile },
    awarded: true,
    xpEarned: 15,
  };
}
