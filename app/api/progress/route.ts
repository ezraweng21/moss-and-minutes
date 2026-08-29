import { getCurrentUser } from '@/app/auth';
import { getD1 } from '@/db';

export const dynamic = 'force-dynamic';

const SECRET_IDS = ['windmill', 'train', 'pond', 'mailbox', 'chimney', 'mushroom'];
const BIOMES = [
  'meadow',
  'alpine',
  'autumn',
  'coastal',
  'moonlit',
  'coral',
  'volcanic',
  'desert',
  'marsh',
  'crystal',
] as const;
const DEFAULT_BIOME = 'meadow';
const DETAILS_PER_SESSION = 24;

type Biome = (typeof BIOMES)[number];
type BiomeStats = { sessions: number; minutes: number; details: number };

type PlayerRow = {
  user_id: string;
  email: string;
  display_name: string | null;
  xp: number;
  level: number;
  streak_days: number;
  longest_streak: number;
  total_sessions: number;
  total_minutes: number;
  total_details: number;
  secrets_found: string;
  last_session_date: string | null;
};

let schemaReady: Promise<void> | null = null;

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  const db = getD1();
  schemaReady = (async () => {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS players (
        user_id TEXT PRIMARY KEY NOT NULL,
        email TEXT NOT NULL,
        display_name TEXT,
        xp INTEGER DEFAULT 0 NOT NULL,
        level INTEGER DEFAULT 1 NOT NULL,
        streak_days INTEGER DEFAULT 0 NOT NULL,
        longest_streak INTEGER DEFAULT 0 NOT NULL,
        total_sessions INTEGER DEFAULT 0 NOT NULL,
        total_minutes INTEGER DEFAULT 0 NOT NULL,
        total_details INTEGER DEFAULT 0 NOT NULL,
        secrets_found TEXT DEFAULT '[]' NOT NULL,
        last_session_date TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS focus_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL,
        focus_minutes INTEGER NOT NULL,
        xp_earned INTEGER NOT NULL,
        details_built INTEGER DEFAULT 24 NOT NULL,
        mode TEXT DEFAULT 'focus' NOT NULL,
        date_key TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS biome_progress (
        user_id TEXT NOT NULL,
        biome TEXT NOT NULL,
        sessions INTEGER DEFAULT 0 NOT NULL,
        minutes INTEGER DEFAULT 0 NOT NULL,
        details INTEGER DEFAULT 0 NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, biome),
        FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
      )`),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_date ON focus_sessions(user_id, date_key)'),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed ON focus_sessions(user_id, completed_at)'),
    ]);
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_players_email ON players(email)').run();
    await db.prepare('PRAGMA optimize').run();
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

function levelFromXp(xp: number) {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 400)) + 1;
}

function xpFloorForLevel(level: number) {
  return Math.pow(Math.max(0, level - 1), 2) * 400;
}

function titleForLevel(level: number) {
  const titles = ['Hill Scout', 'Pathmaker', 'Garden Tender', 'Cottage Keeper', 'Valley Architect', 'Lantern Warden', 'Storybook Builder', 'Moss Master', 'Timekeeper', 'Worldsmith'];
  return titles[Math.min(level, titles.length) - 1] ?? 'Worldsmith';
}

function parseSecrets(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function isBiome(value: unknown): value is Biome {
  return typeof value === 'string' && (BIOMES as readonly string[]).includes(value);
}

function dayDifference(previous: string | null, current: string) {
  if (!previous) return null;
  const first = Date.parse(`${previous}T00:00:00Z`);
  const second = Date.parse(`${current}T00:00:00Z`);
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
  return Math.round((second - first) / 86_400_000);
}

async function ensurePlayer(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) {
  const db = getD1();
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO players (user_id, email, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, display_name = excluded.display_name, updated_at = excluded.updated_at`)
    .bind(user.userId, user.email, user.displayName, now, now)
    .run();
}

async function dashboard(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, award?: { xp: number; label: string }) {
  const db = getD1();
  const player = await db.prepare('SELECT * FROM players WHERE user_id = ?').bind(user.userId).first<PlayerRow>();
  if (!player) throw new Error('Player profile was not created.');

  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 365);
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  const activityResult = await db.prepare(`SELECT date_key, COUNT(*) AS sessions, SUM(focus_minutes) AS minutes
    FROM focus_sessions WHERE user_id = ? AND date_key >= ? GROUP BY date_key ORDER BY date_key`)
    .bind(user.userId, cutoffKey)
    .all<{ date_key: string; sessions: number; minutes: number }>();
  const recentResult = await db.prepare(`SELECT id, date_key, focus_minutes, xp_earned, completed_at
    FROM focus_sessions WHERE user_id = ? ORDER BY completed_at DESC LIMIT 8`)
    .bind(user.userId)
    .all<{ id: string; date_key: string; focus_minutes: number; xp_earned: number; completed_at: string }>();
  const biomeResult = await db.prepare(`SELECT biome, sessions, minutes, details
    FROM biome_progress WHERE user_id = ?`)
    .bind(user.userId)
    .all<{ biome: string; sessions: number; minutes: number; details: number }>();

  const biomes = Object.fromEntries(
    BIOMES.map((biome) => [biome, { sessions: 0, minutes: 0, details: 0 }]),
  ) as Record<Biome, BiomeStats>;
  for (const row of biomeResult.results ?? []) {
    if (!isBiome(row.biome)) continue;
    biomes[row.biome] = {
      sessions: Number(row.sessions) || 0,
      minutes: Number(row.minutes) || 0,
      details: Number(row.details) || 0,
    };
  }

  const currentFloor = xpFloorForLevel(player.level);
  const nextFloor = xpFloorForLevel(player.level + 1);
  return {
    account: { email: user.email, displayName: user.displayName },
    profile: {
      xp: player.xp,
      level: player.level,
      title: titleForLevel(player.level),
      xpIntoLevel: player.xp - currentFloor,
      xpForNextLevel: nextFloor - currentFloor,
      streakDays: player.streak_days,
      longestStreak: player.longest_streak,
      totalSessions: player.total_sessions,
      totalMinutes: player.total_minutes,
      totalDetails: player.total_details,
      secretsFound: parseSecrets(player.secrets_found),
      unlockedDetails: Math.min(96, 8 + (player.level - 1) * 6 + Math.floor(player.total_sessions / 3)),
      chapter: Math.floor((player.level - 1) / 3) + 1,
    },
    activity: activityResult.results ?? [],
    recent: recentResult.results ?? [],
    biomes,
    award: award ?? null,
  };
}

export async function GET(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: 'Sign in to see your progress.' }, { status: 401 });
  await ensureSchema();
  await ensurePlayer(user);
  return Response.json(await dashboard(user), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: 'Sign in to save progress.' }, { status: 401 });
  await ensureSchema();
  await ensurePlayer(user);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: 'Invalid progress update.' }, { status: 400 });

  const db = getD1();
  const player = await db.prepare('SELECT * FROM players WHERE user_id = ?').bind(user.userId).first<PlayerRow>();
  if (!player) return Response.json({ error: 'Player profile unavailable.' }, { status: 500 });

  if (body.kind === 'secret') {
    const secretId = typeof body.secretId === 'string' ? body.secretId : '';
    if (!SECRET_IDS.includes(secretId)) return Response.json({ error: 'Unknown secret.' }, { status: 400 });
    const secrets = parseSecrets(player.secrets_found);
    if (!secrets.includes(secretId)) {
      secrets.push(secretId);
      const nextXp = player.xp + 15;
      const nextLevel = levelFromXp(nextXp);
      await db.prepare('UPDATE players SET secrets_found = ?, xp = ?, level = ?, updated_at = ? WHERE user_id = ?')
        .bind(JSON.stringify(secrets), nextXp, nextLevel, new Date().toISOString(), user.userId)
        .run();
      return Response.json(await dashboard(user, { xp: 15, label: 'Secret discovered' }));
    }
    return Response.json(await dashboard(user));
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.slice(0, 80) : '';
  const dateKey = typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey) ? body.dateKey : '';
  const durationSeconds = Number(body.durationSeconds);
  const mode = body.mode === 'focus' ? 'focus' : '';
  const biome = body.biome === undefined ? DEFAULT_BIOME : body.biome;
  if (!sessionId || !dateKey || !mode || !Number.isFinite(durationSeconds) || durationSeconds < 60 || durationSeconds > 10_800) {
    return Response.json({ error: 'Invalid focus session.' }, { status: 400 });
  }
  if (!isBiome(biome)) return Response.json({ error: 'Unknown biome.' }, { status: 400 });
  const duplicate = await db.prepare('SELECT id FROM focus_sessions WHERE id = ? AND user_id = ?').bind(sessionId, user.userId).first();
  if (duplicate) return Response.json(await dashboard(user));

  const focusMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const xpEarned = Math.min(1600, focusMinutes * 12 + 50);
  const nextXp = player.xp + xpEarned;
  const nextLevel = levelFromXp(nextXp);
  const gap = dayDifference(player.last_session_date, dateKey);
  const nextStreak = gap === 0 ? Math.max(1, player.streak_days) : gap === 1 ? player.streak_days + 1 : 1;
  const nextLongest = Math.max(player.longest_streak, nextStreak);
  const completedAt = new Date().toISOString();

  await db.batch([
    db.prepare(`INSERT INTO focus_sessions
      (id, user_id, duration_seconds, focus_minutes, xp_earned, details_built, mode, date_key, completed_at)
      VALUES (?, ?, ?, ?, ?, ${DETAILS_PER_SESSION}, 'focus', ?, ?)`)
      .bind(sessionId, user.userId, Math.round(durationSeconds), focusMinutes, xpEarned, dateKey, completedAt),
    db.prepare(`UPDATE players SET xp = ?, level = ?, streak_days = ?, longest_streak = ?,
      total_sessions = total_sessions + 1, total_minutes = total_minutes + ?, total_details = total_details + ${DETAILS_PER_SESSION},
      last_session_date = ?, updated_at = ? WHERE user_id = ?`)
      .bind(nextXp, nextLevel, nextStreak, nextLongest, focusMinutes, dateKey, completedAt, user.userId),
    db.prepare(`INSERT INTO biome_progress (user_id, biome, sessions, minutes, details, updated_at)
      VALUES (?, ?, 1, ?, ?, ?)
      ON CONFLICT(user_id, biome) DO UPDATE SET
        sessions = biome_progress.sessions + 1,
        minutes = biome_progress.minutes + excluded.minutes,
        details = biome_progress.details + excluded.details,
        updated_at = excluded.updated_at`)
      .bind(user.userId, biome, focusMinutes, DETAILS_PER_SESSION, completedAt),
  ]);

  return Response.json(await dashboard(user, { xp: xpEarned, label: `${focusMinutes} focused minutes` }));
}
