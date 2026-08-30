import { getCurrentUser } from '@/app/auth';
import { normalizeWorldSystemState } from '@/components/world-systems';
import { getD1 } from '@/db';

export const dynamic = 'force-dynamic';

const SECRET_IDS = [
  'windmill',
  'train',
  'pond',
  'mailbox',
  'chimney',
  'mushroom',
];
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
const MAX_WORLD_STATE_BYTES = 64 * 1024;
const encoder = new TextEncoder();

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
        biome TEXT DEFAULT 'meadow' NOT NULL,
        task_title TEXT,
        town_summary TEXT,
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
      db.prepare(`CREATE TABLE IF NOT EXISTS world_state (
        user_id TEXT PRIMARY KEY NOT NULL,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
      )`),
      db.prepare(`CREATE TRIGGER IF NOT EXISTS focus_session_progress_v1
      AFTER INSERT ON focus_sessions
      BEGIN
        UPDATE players SET
          xp = xp + NEW.xp_earned,
          level = CAST(floor(sqrt((xp + NEW.xp_earned) / 400.0)) AS INTEGER) + 1,
          streak_days = COALESCE((
            SELECT COUNT(*)
            FROM (
              SELECT
                date_key,
                ROW_NUMBER() OVER (ORDER BY date_key DESC) - 1 AS day_offset,
                MAX(date_key) OVER () AS latest_date
              FROM (
                SELECT DISTINCT date_key
                FROM focus_sessions
                WHERE user_id = NEW.user_id
              )
            )
            WHERE CAST(julianday(latest_date) - julianday(date_key) AS INTEGER) = day_offset
          ), 0),
          longest_streak = COALESCE((
            SELECT MAX(run_length)
            FROM (
              SELECT COUNT(*) AS run_length
              FROM (
                SELECT
                  date_key,
                  CAST(julianday(date_key) AS INTEGER) - ROW_NUMBER() OVER (ORDER BY date_key) AS island_key
                FROM (
                  SELECT DISTINCT date_key
                  FROM focus_sessions
                  WHERE user_id = NEW.user_id
                )
              )
              GROUP BY island_key
            )
          ), 0),
          total_sessions = total_sessions + 1,
          total_minutes = total_minutes + NEW.focus_minutes,
          total_details = total_details + NEW.details_built,
          last_session_date = (
            SELECT MAX(date_key)
            FROM focus_sessions
            WHERE user_id = NEW.user_id
          ),
          updated_at = MAX(updated_at, NEW.completed_at)
        WHERE user_id = NEW.user_id;

        INSERT INTO biome_progress (user_id, biome, sessions, minutes, details, updated_at)
        VALUES (NEW.user_id, NEW.biome, 1, NEW.focus_minutes, NEW.details_built, NEW.completed_at)
        ON CONFLICT(user_id, biome) DO UPDATE SET
          sessions = biome_progress.sessions + 1,
          minutes = biome_progress.minutes + excluded.minutes,
          details = biome_progress.details + excluded.details,
          updated_at = MAX(biome_progress.updated_at, excluded.updated_at);
      END`),
      db.prepare(
        'CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_date ON focus_sessions(user_id, date_key)',
      ),
      db.prepare(
        'CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed ON focus_sessions(user_id, completed_at)',
      ),
    ]);
    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_players_email ON players(email)')
      .run();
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

function parseSecrets(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function isBiome(value: unknown): value is Biome {
  return (
    typeof value === 'string' && (BIOMES as readonly string[]).includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanOptionalText(value: unknown, limit: number) {
  if (typeof value !== 'string') return null;
  const clean = Array.from(value, (character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : character;
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? clean.slice(0, limit) : null;
}

async function ensurePlayer(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
) {
  const db = getD1();
  const now = new Date().toISOString();
  await db
    .prepare(`INSERT INTO players (user_id, email, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, display_name = excluded.display_name, updated_at = excluded.updated_at`)
    .bind(user.userId, user.email, user.displayName, now, now)
    .run();
}

async function dashboard(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  award?: { xp: number; label: string },
) {
  const db = getD1();
  const player = await db
    .prepare('SELECT * FROM players WHERE user_id = ?')
    .bind(user.userId)
    .first<PlayerRow>();
  if (!player) throw new Error('Player profile was not created.');

  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 365);
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  const activityResult = await db
    .prepare(`SELECT date_key, COUNT(*) AS sessions, SUM(focus_minutes) AS minutes
    FROM focus_sessions WHERE user_id = ? AND date_key >= ? GROUP BY date_key ORDER BY date_key`)
    .bind(user.userId, cutoffKey)
    .all<{ date_key: string; sessions: number; minutes: number }>();
  const recentResult = await db
    .prepare(`SELECT id, biome, task_title, town_summary, date_key, focus_minutes, xp_earned, completed_at
    FROM focus_sessions WHERE user_id = ? ORDER BY completed_at DESC LIMIT 8`)
    .bind(user.userId)
    .all<{
      id: string;
      biome: string;
      task_title: string | null;
      town_summary: string | null;
      date_key: string;
      focus_minutes: number;
      xp_earned: number;
      completed_at: string;
    }>();
  const biomeResult = await db
    .prepare(`SELECT biome, sessions, minutes, details
    FROM biome_progress WHERE user_id = ?`)
    .bind(user.userId)
    .all<{
      biome: string;
      sessions: number;
      minutes: number;
      details: number;
    }>();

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

  const level = levelFromXp(player.xp);
  const currentFloor = xpFloorForLevel(level);
  const nextFloor = xpFloorForLevel(level + 1);
  return {
    account: { email: user.email, displayName: user.displayName },
    profile: {
      xp: player.xp,
      level,
      title: titleForLevel(level),
      xpIntoLevel: player.xp - currentFloor,
      xpForNextLevel: nextFloor - currentFloor,
      streakDays: player.streak_days,
      longestStreak: player.longest_streak,
      totalSessions: player.total_sessions,
      totalMinutes: player.total_minutes,
      totalDetails: player.total_details,
      secretsFound: parseSecrets(player.secrets_found),
      unlockedDetails: Math.min(
        96,
        8 + (level - 1) * 6 + Math.floor(player.total_sessions / 3),
      ),
      chapter: Math.floor((level - 1) / 3) + 1,
    },
    activity: activityResult.results ?? [],
    recent: recentResult.results ?? [],
    biomes,
    award: award ?? null,
  };
}

export async function GET(request: Request) {
  const user = await getCurrentUser(request);
  if (!user)
    return Response.json(
      { error: 'Sign in to see your progress.' },
      { status: 401 },
    );
  await ensureSchema();
  await ensurePlayer(user);
  return Response.json(await dashboard(user), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (!user)
    return Response.json(
      { error: 'Sign in to save progress.' },
      { status: 401 },
    );
  await ensureSchema();
  await ensurePlayer(user);
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body)
    return Response.json(
      { error: 'Invalid progress update.' },
      { status: 400 },
    );

  const db = getD1();
  if (body.kind === 'secret') {
    const secretId = typeof body.secretId === 'string' ? body.secretId : '';
    if (!SECRET_IDS.includes(secretId))
      return Response.json({ error: 'Unknown secret.' }, { status: 400 });
    const updatedAt = new Date().toISOString();
    const result = await db
      .prepare(`UPDATE players SET
        secrets_found = json_insert(
          CASE WHEN json_valid(secrets_found) THEN secrets_found ELSE '[]' END,
          '$[#]', ?
        ),
        xp = xp + 15,
        level = CAST(floor(sqrt((xp + 15) / 400.0)) AS INTEGER) + 1,
        updated_at = ?
      WHERE user_id = ?
        AND NOT EXISTS (
          SELECT 1
          FROM json_each(
            CASE WHEN json_valid(secrets_found) THEN secrets_found ELSE '[]' END
          )
          WHERE value = ?
        )`)
      .bind(secretId, updatedAt, user.userId, secretId)
      .run();
    const award = result.meta.changes
      ? { xp: 15, label: 'Secret discovered' }
      : undefined;
    return Response.json(await dashboard(user, award));
  }

  const sessionId =
    typeof body.sessionId === 'string' ? body.sessionId.slice(0, 80) : '';
  const dateKey =
    typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
      ? body.dateKey
      : '';
  const durationSeconds = Number(body.durationSeconds);
  const mode = body.mode === 'focus' ? 'focus' : '';
  const biome = body.biome === undefined ? DEFAULT_BIOME : body.biome;
  const taskTitle = cleanOptionalText(body.taskTitle, 100);
  const townSummary = cleanOptionalText(body.townSummary, 240);
  if (
    !sessionId ||
    !dateKey ||
    !mode ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 60 ||
    durationSeconds > 10_800
  ) {
    return Response.json({ error: 'Invalid focus session.' }, { status: 400 });
  }
  if (!isBiome(biome))
    return Response.json({ error: 'Unknown biome.' }, { status: 400 });
  let worldStateJson: string | null = null;
  if (body.worldState !== undefined) {
    if (!isRecord(body.worldState)) {
      return Response.json(
        { error: 'World state must be a JSON object.' },
        { status: 400 },
      );
    }
    worldStateJson = JSON.stringify(normalizeWorldSystemState(body.worldState));
    if (encoder.encode(worldStateJson).byteLength > MAX_WORLD_STATE_BYTES) {
      return Response.json(
        { error: 'Normalized world state is too large to save.' },
        { status: 413 },
      );
    }
  }
  const focusMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const xpEarned = Math.min(1600, focusMinutes * 12 + 50);
  const completedAt = new Date().toISOString();

  const insertSession = db
    .prepare(`INSERT INTO focus_sessions
      (id, user_id, duration_seconds, focus_minutes, xp_earned, details_built, mode, biome, task_title, town_summary, date_key, completed_at)
      VALUES (?, ?, ?, ?, ?, ${DETAILS_PER_SESSION}, 'focus', ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING`)
    .bind(
      sessionId,
      user.userId,
      Math.round(durationSeconds),
      focusMinutes,
      xpEarned,
      biome,
      taskTitle,
      townSummary,
      dateKey,
      completedAt,
    );
  const result = worldStateJson
    ? (
        await db.batch([
          insertSession,
          db
            .prepare(`INSERT INTO world_state (user_id, state_json, updated_at)
            SELECT ?, ?, ?
            WHERE changes() = 1
            ON CONFLICT(user_id) DO UPDATE SET
              state_json = excluded.state_json,
              updated_at = excluded.updated_at
            WHERE world_state.updated_at <= excluded.updated_at`)
            .bind(user.userId, worldStateJson, completedAt),
        ])
      )[0]
    : await insertSession.run();

  if (!result) throw new Error('Session update did not return a result.');

  if (!result.meta.changes) {
    const existing = await db
      .prepare('SELECT user_id FROM focus_sessions WHERE id = ?')
      .bind(sessionId)
      .first<{ user_id: string }>();
    if (existing?.user_id !== user.userId) {
      return Response.json(
        { error: 'That session identifier is already in use.' },
        { status: 409 },
      );
    }
    return Response.json(await dashboard(user));
  }

  return Response.json(
    await dashboard(user, {
      xp: xpEarned,
      label: `${focusMinutes} focused minutes`,
    }),
  );
}
