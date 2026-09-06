import { env } from 'cloudflare:workers';
import { getCurrentUser } from '@/app/auth';
import { isSameOriginMutation } from '@/app/auth-security';
import {
  mergeGuestProgressStates,
  normalizeGuestProgressState,
} from '@/components/guest-progress';
import { normalizeWorldSystemState } from '@/components/world-systems';
import { getD1 } from '@/db';
import { mergeGuestWorldImport } from '@/lib/focus-persistence';
import {
  completionMetadata,
  normalizeSessionId,
} from '@/lib/progress-integrity';
import { resolveApplicationOrigin } from '@/lib/site-config';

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
const MAX_PROGRESS_STATE_BYTES = 64 * 1024;
const MAX_PROGRESS_INPUT_BYTES =
  MAX_WORLD_STATE_BYTES + MAX_PROGRESS_STATE_BYTES + 8 * 1024;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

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

type ExistingSessionRow = {
  user_id: string;
  duration_seconds: number;
  biome: string;
  task_title: string | null;
  town_summary: string | null;
  date_key: string;
  completed_at: string;
};

type GuestImportRow = {
  state_json: string;
};

type GuestImportWorldRow = {
  revision: number;
  world_state_json: string | null;
};

type StoredWorldRow = {
  state_json: string;
  revision: number;
};

class RequestBodyError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'RequestBodyError';
    this.status = status;
  }
}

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
        revision INTEGER DEFAULT 0 NOT NULL,
        FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS guest_progress_imports (
        user_id TEXT NOT NULL,
        source_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        state_json TEXT NOT NULL,
        world_state_json TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, source_id),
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

function parseWorldState(value: string | null | undefined) {
  if (!value) return normalizeWorldSystemState(null);
  try {
    return normalizeWorldSystemState(JSON.parse(value));
  } catch {
    return normalizeWorldSystemState(null);
  }
}

async function storeGuestImportWithWorld({
  userId,
  sourceId,
  revision,
  stateJson,
  worldStateJson,
  updatedAt,
}: {
  userId: string;
  sourceId: string;
  revision: number;
  stateJson: string;
  worldStateJson: string;
  updatedAt: string;
}) {
  const db = getD1();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const previousImport = await db
      .prepare(`SELECT revision, world_state_json
        FROM guest_progress_imports WHERE user_id = ? AND source_id = ?`)
      .bind(userId, sourceId)
      .first<GuestImportWorldRow>();
    const previousImportRevision = Number(previousImport?.revision) || 0;
    if (previousImportRevision >= revision) return false;
    const currentWorld = await db
      .prepare('SELECT state_json, revision FROM world_state WHERE user_id = ?')
      .bind(userId)
      .first<StoredWorldRow>();
    const currentWorldRevision = Number(currentWorld?.revision) || 0;
    const nextWorld = mergeGuestWorldImport(
      parseWorldState(previousImport?.world_state_json),
      parseWorldState(worldStateJson),
      parseWorldState(currentWorld?.state_json),
    );
    const nextWorldJson = JSON.stringify(nextWorld);
    const nextWorldRevision = currentWorldRevision + 1;
    const results = await db.batch([
      db
        .prepare(`INSERT INTO world_state
          (user_id, state_json, updated_at, revision)
          SELECT ?, ?, ?, ?
          WHERE COALESCE((SELECT revision FROM guest_progress_imports
            WHERE user_id = ? AND source_id = ?), 0) = ?
          ON CONFLICT(user_id) DO UPDATE SET
            state_json = excluded.state_json,
            updated_at = excluded.updated_at,
            revision = excluded.revision
          WHERE world_state.revision = ?
            AND COALESCE((SELECT revision FROM guest_progress_imports
              WHERE user_id = ? AND source_id = ?), 0) = ?`)
        .bind(
          userId,
          nextWorldJson,
          updatedAt,
          nextWorldRevision,
          userId,
          sourceId,
          previousImportRevision,
          currentWorldRevision,
          userId,
          sourceId,
          previousImportRevision,
        ),
      db
        .prepare(`INSERT INTO guest_progress_imports
          (user_id, source_id, revision, state_json, world_state_json, updated_at)
          SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1
          ON CONFLICT(user_id, source_id) DO UPDATE SET
            revision = excluded.revision,
            state_json = excluded.state_json,
            world_state_json = excluded.world_state_json,
            updated_at = excluded.updated_at
          WHERE guest_progress_imports.revision = ? AND changes() = 1`)
        .bind(
          userId,
          sourceId,
          revision,
          stateJson,
          worldStateJson,
          updatedAt,
          previousImportRevision,
        ),
    ]);
    if (results[0]?.meta.changes && results[1]?.meta.changes) return true;
  }
  throw new Error('Guest world import conflicted too many times.');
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
  const clean = value
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? clean.slice(0, limit) : null;
}

async function readBoundJson(request: Request): Promise<unknown> {
  const announcedLength = request.headers.get('content-length');
  if (announcedLength) {
    const bytes = Number(announcedLength);
    if (!Number.isFinite(bytes) || bytes < 0)
      throw new RequestBodyError('Invalid Content-Length header.');
    if (bytes > MAX_PROGRESS_INPUT_BYTES) {
      throw new RequestBodyError(
        'Progress update is too large. Keep the request under 72 KB.',
        413,
      );
    }
  }
  if (!request.body)
    throw new RequestBodyError('A JSON request body is required.');

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > MAX_PROGRESS_INPUT_BYTES) {
        await reader.cancel();
        throw new RequestBodyError(
          'Progress update is too large. Keep the request under 72 KB.',
          413,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    throw new RequestBodyError('Request body must be valid UTF-8 JSON.');
  }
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
    FROM focus_sessions WHERE user_id = ? ORDER BY completed_at DESC LIMIT 60`)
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
  const guestImportResult = await db
    .prepare(
      'SELECT state_json FROM guest_progress_imports WHERE user_id = ? ORDER BY source_id',
    )
    .bind(user.userId)
    .all<GuestImportRow>();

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

  const guestImports = (guestImportResult.results ?? []).flatMap((row) => {
    try {
      return [normalizeGuestProgressState(JSON.parse(row.state_json))];
    } catch {
      return [];
    }
  });
  const combined = mergeGuestProgressStates([
    {
      profile: {
        xp: player.xp,
        longestStreak: player.longest_streak,
        secretsFound: parseSecrets(player.secrets_found),
      },
      activity: activityResult.results ?? [],
      biomes,
      recent: recentResult.results ?? [],
      recentSessionIds: (recentResult.results ?? []).map(({ id }) => id),
    },
    ...guestImports,
  ]);
  return {
    account: {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
    },
    profile: combined.profile,
    activity: combined.activity,
    recent: combined.recent,
    biomes: combined.biomes,
    award: award ?? null,
  };
}

export async function GET(request: Request) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser(request);
  } catch (error) {
    console.error('Unable to validate the progress session.', error);
    return Response.json(
      { error: 'Your account session could not be checked right now.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (!user)
    return Response.json(
      { error: 'Sign in to see your progress.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  try {
    await ensureSchema();
    await ensurePlayer(user);
    return Response.json(await dashboard(user), {
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error('Unable to load progress.', error);
    return Response.json(
      { error: 'Your progress could not be loaded right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser(request);
  } catch (error) {
    console.error('Unable to validate the progress session.', error);
    return Response.json(
      { error: 'Your account session could not be checked right now.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (!user)
    return Response.json(
      { error: 'Sign in to save progress.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  if (
    !isSameOriginMutation(
      request,
      resolveApplicationOrigin(request.url, env.APP_ORIGIN),
    )
  ) {
    return Response.json(
      { error: 'This request must come from the Moss & Minutes page.' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }
  try {
    await ensureSchema();
    await ensurePlayer(user);
  } catch (error) {
    console.error('Unable to prepare progress storage.', error);
    return Response.json(
      { error: 'Progress storage is temporarily unavailable.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  let rawBody: unknown;
  try {
    rawBody = await readBoundJson(request);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    return Response.json(
      { error: 'Progress update could not be read.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (!isRecord(rawBody))
    return Response.json(
      { error: 'Invalid progress update.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  const body = rawBody;

  try {
    const db = getD1();
    if (body.kind === 'guest_import') {
      const sourceId =
        typeof body.sourceId === 'string' ? body.sourceId.trim() : '';
      const revision = Number(body.revision);
      if (
        !/^[a-z0-9][a-z0-9:_-]{0,79}$/i.test(sourceId) ||
        !Number.isSafeInteger(revision) ||
        revision < 1 ||
        !isRecord(body.state)
      ) {
        return Response.json(
          { error: 'Invalid guest progress import.' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const normalizedState = normalizeGuestProgressState(body.state);
      const stateJson = JSON.stringify(normalizedState);
      let worldStateJson: string | null = null;
      if (body.worldState !== undefined) {
        if (!isRecord(body.worldState)) {
          return Response.json(
            { error: 'Guest world state must be a JSON object.' },
            { status: 400, headers: NO_STORE_HEADERS },
          );
        }
        worldStateJson = JSON.stringify(
          normalizeWorldSystemState(body.worldState),
        );
      }
      if (
        encoder.encode(stateJson).byteLength > MAX_PROGRESS_STATE_BYTES ||
        encoder.encode(worldStateJson ?? '').byteLength > MAX_WORLD_STATE_BYTES
      ) {
        return Response.json(
          { error: 'Guest progress or world state is too large to import.' },
          { status: 413, headers: NO_STORE_HEADERS },
        );
      }
      const updatedAt = new Date().toISOString();
      const applied = worldStateJson
        ? await storeGuestImportWithWorld({
            userId: user.userId,
            sourceId,
            revision,
            stateJson,
            worldStateJson,
            updatedAt,
          })
        : (
            await db
              .prepare(`INSERT INTO guest_progress_imports
                (user_id, source_id, revision, state_json, world_state_json, updated_at)
                VALUES (?, ?, ?, ?, NULL, ?)
                ON CONFLICT(user_id, source_id) DO UPDATE SET
                  revision = excluded.revision,
                  state_json = excluded.state_json,
                  updated_at = excluded.updated_at
                WHERE excluded.revision > guest_progress_imports.revision`)
              .bind(user.userId, sourceId, revision, stateJson, updatedAt)
              .run()
          ).meta.changes > 0;
      return Response.json(
        {
          ...(await dashboard(user)),
          sync: { kind: 'guest_import', applied },
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    if (body.kind === 'secret') {
      const secretId = typeof body.secretId === 'string' ? body.secretId : '';
      if (!SECRET_IDS.includes(secretId))
        return Response.json(
          { error: 'Unknown secret.' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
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
      return Response.json(await dashboard(user, award), {
        headers: NO_STORE_HEADERS,
      });
    }

    const sessionId = normalizeSessionId(body.sessionId);
    const hasExplicitCompletedAt = body.completedAt !== undefined;
    const completion = completionMetadata(body.dateKey, body.completedAt);
    const dateKey = completion?.dateKey ?? '';
    const completedAt = completion?.completedAt ?? '';
    const durationSeconds = body.durationSeconds;
    const mode = body.mode === 'focus' ? 'focus' : '';
    const biome = body.biome === undefined ? DEFAULT_BIOME : body.biome;
    const taskTitle = cleanOptionalText(body.taskTitle, 100);
    const townSummary = cleanOptionalText(body.townSummary, 240);
    if (
      !sessionId ||
      !dateKey ||
      !mode ||
      body.kind !== 'session' ||
      typeof durationSeconds !== 'number' ||
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 60 ||
      durationSeconds > 10_800
    ) {
      return Response.json(
        { error: 'Invalid focus session.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (!isBiome(biome))
      return Response.json(
        { error: 'Unknown biome.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    if (body.worldState !== undefined) {
      if (!isRecord(body.worldState)) {
        return Response.json(
          { error: 'World state must be a JSON object.' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const normalizedWorldState = normalizeWorldSystemState(body.worldState);
      if (
        !normalizedWorldState.livingTown.recentSessionIds.includes(sessionId) ||
        !normalizedWorldState.livingTown.chronicle.some(
          (entry) =>
            entry.id === `session-${sessionId}` && entry.biome === biome,
        )
      ) {
        return Response.json(
          {
            error: 'World state does not include this completed session.',
            code: 'session_state_mismatch',
            retryable: false,
          },
          { status: 409, headers: NO_STORE_HEADERS },
        );
      }
      if (!townSummary) {
        return Response.json(
          {
            error:
              'A town summary is required when saving session-built world state.',
            code: 'session_state_mismatch',
            retryable: false,
          },
          { status: 409, headers: NO_STORE_HEADERS },
        );
      }
      const worldStateJson = JSON.stringify(normalizedWorldState);
      if (encoder.encode(worldStateJson).byteLength > MAX_WORLD_STATE_BYTES) {
        return Response.json(
          { error: 'Normalized world state is too large to save.' },
          { status: 413, headers: NO_STORE_HEADERS },
        );
      }
    }
    const focusMinutes = Math.max(1, Math.round(durationSeconds / 60));
    const xpEarned = Math.min(1600, focusMinutes * 12 + 50);

    const insertSession = db
      .prepare(`INSERT INTO focus_sessions
      (id, user_id, duration_seconds, focus_minutes, xp_earned, details_built, mode, biome, task_title, town_summary, date_key, completed_at)
      VALUES (?, ?, ?, ?, ?, ${DETAILS_PER_SESSION}, 'focus', ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING`)
      .bind(
        sessionId,
        user.userId,
        durationSeconds,
        focusMinutes,
        xpEarned,
        biome,
        taskTitle,
        townSummary,
        dateKey,
        completedAt,
      );
    const result = await insertSession.run();

    if (!result) throw new Error('Session update did not return a result.');

    if (!result.meta.changes) {
      const existing = await db
        .prepare(`SELECT user_id, duration_seconds, biome, task_title, town_summary, date_key, completed_at
        FROM focus_sessions WHERE id = ?`)
        .bind(sessionId)
        .first<ExistingSessionRow>();
      if (existing?.user_id !== user.userId) {
        return Response.json(
          {
            error: 'That session identifier is already in use.',
            code: 'session_id_conflict',
            retryable: false,
          },
          { status: 409, headers: NO_STORE_HEADERS },
        );
      }
      if (
        existing.duration_seconds !== durationSeconds ||
        existing.biome !== biome ||
        existing.task_title !== taskTitle ||
        existing.town_summary !== townSummary ||
        existing.date_key !== dateKey ||
        (hasExplicitCompletedAt && existing.completed_at !== completedAt)
      ) {
        return Response.json(
          {
            error: 'That session identifier belongs to a different session.',
            code: 'session_payload_conflict',
            retryable: false,
          },
          { status: 409, headers: NO_STORE_HEADERS },
        );
      }
      return Response.json(await dashboard(user), {
        headers: NO_STORE_HEADERS,
      });
    }

    return Response.json(
      await dashboard(user, {
        xp: xpEarned,
        label: `${focusMinutes} focused minutes`,
      }),
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error('Unable to save progress.', error);
    return Response.json(
      { error: 'Your progress could not be saved right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
