import { env } from 'cloudflare:workers';
import { getCurrentUser } from '@/app/auth';
import { isSameOriginMutation } from '@/app/auth-security';
import { normalizeGuestProgressState } from '@/components/guest-progress';
import { advanceLivingTownAfterSession } from '@/components/living-town';
import {
  normalizeWorldSystemState,
  type WorldSystemState,
} from '@/components/world-systems';
import { BIOME_BY_ID, type BiomeId } from '@/components/world-config';
import { getD1 } from '@/db';
import {
  resolveWorldMutationState,
  WorldRebaseConflictError,
} from '@/lib/focus-persistence';
import { normalizeSessionId } from '@/lib/progress-integrity';
import { resolveApplicationOrigin } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

const MAX_WORLD_STATE_BYTES = 64 * 1024;
const MAX_WORLD_REQUEST_BYTES = MAX_WORLD_STATE_BYTES * 2 + 8 * 1024;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<typeof getCurrentUser>>
>;
type WorldStateRow = {
  state_json: string;
  updated_at: string;
  revision: number;
};
type WorldMutationRow = {
  revision: number;
  desired_state_json: string;
};
type RecoverableSessionRow = {
  id: string;
  biome: string;
  focus_minutes: number;
  task_title: string | null;
  completed_at: string;
};

class RequestBodyError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'RequestBodyError';
    this.status = status;
  }
}

class StoredStateError extends Error {
  constructor() {
    super('Stored world state is not valid JSON.');
    this.name = 'StoredStateError';
  }
}

let schemaReady: Promise<void> | null = null;

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  const db = getD1();
  schemaReady = db
    .batch([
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
      db.prepare(`CREATE TABLE IF NOT EXISTS world_state (
      user_id TEXT PRIMARY KEY NOT NULL,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      revision INTEGER DEFAULT 0 NOT NULL,
      FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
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
      db.prepare(`CREATE TABLE IF NOT EXISTS world_mutations (
      user_id TEXT NOT NULL,
      mutation_id TEXT NOT NULL,
      revision INTEGER NOT NULL,
      desired_state_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, mutation_id),
      FOREIGN KEY (user_id) REFERENCES players(user_id) ON DELETE CASCADE
    )`),
    ])
    .then(() => undefined)
    .catch((error) => {
      schemaReady = null;
      throw error;
    });
  return schemaReady;
}

async function ensurePlayer(user: AuthenticatedUser) {
  const now = new Date().toISOString();
  await getD1()
    .prepare(`INSERT INTO players (user_id, email, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      email = excluded.email,
      display_name = excluded.display_name,
      updated_at = excluded.updated_at`)
    .bind(user.userId, user.email, user.displayName, now, now)
    .run();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseStoredState(value: string | null | undefined) {
  if (!value) return normalizeWorldSystemState(null);
  try {
    return normalizeWorldSystemState(JSON.parse(value));
  } catch {
    throw new StoredStateError();
  }
}

async function findUnrecognizedSessionIds(
  userId: string,
  sessionIds: string[],
) {
  if (sessionIds.length === 0) return [];
  const storedRow = await getD1()
    .prepare('SELECT state_json FROM world_state WHERE user_id = ?')
    .bind(userId)
    .first<{ state_json: string }>();
  let previouslySaved = new Set<string>();
  if (storedRow?.state_json) {
    try {
      previouslySaved = new Set(
        normalizeWorldSystemState(JSON.parse(storedRow.state_json)).livingTown
          .recentSessionIds,
      );
    } catch {
      // A clean incoming state can still recover a malformed stored document.
    }
  }
  const placeholders = sessionIds.map(() => '?').join(', ');
  const result = await getD1()
    .prepare(
      `SELECT id FROM focus_sessions WHERE user_id = ? AND id IN (${placeholders})`,
    )
    .bind(userId, ...sessionIds)
    .all<{ id: string }>();
  const known = new Set((result.results ?? []).map((row) => row.id));
  for (const imported of await guestImportedTownSessions(userId)) {
    known.add(imported.id);
  }
  return sessionIds.filter((id) => !known.has(id) && !previouslySaved.has(id));
}

async function guestImportedTownSessions(userId: string) {
  const result = await getD1()
    .prepare('SELECT state_json FROM guest_progress_imports WHERE user_id = ?')
    .bind(userId)
    .all<{ state_json: string }>();
  const byId = new Map<string, RecoverableSessionRow>();
  for (const row of result.results ?? []) {
    try {
      const state = normalizeGuestProgressState(JSON.parse(row.state_json));
      for (const session of state.recent) {
        const current = byId.get(session.id);
        if (!current || session.completed_at > current.completed_at) {
          byId.set(session.id, {
            id: session.id,
            biome: session.biome,
            focus_minutes: session.focus_minutes,
            task_title: session.task_title,
            completed_at: session.completed_at,
          });
        }
      }
    } catch {
      // Ignore only the malformed import; valid browser sources still recover.
    }
  }
  return [...byId.values()];
}

async function recoverMissingTownSessions(
  userId: string,
  value: WorldSystemState,
) {
  const result = await getD1()
    .prepare(`SELECT id, biome, focus_minutes, task_title, completed_at
      FROM (
        SELECT id, biome, focus_minutes, task_title, completed_at
        FROM focus_sessions
        WHERE user_id = ? AND town_summary IS NOT NULL
        ORDER BY completed_at DESC, id DESC
        LIMIT 64
      )
      ORDER BY completed_at ASC, id ASC`)
    .bind(userId)
    .all<RecoverableSessionRow>();
  const recoverable = [
    ...(result.results ?? []),
    ...(await guestImportedTownSessions(userId)),
  ]
    .filter(
      (row, index, rows) =>
        rows.findIndex((candidate) => candidate.id === row.id) === index,
    )
    .sort(
      (left, right) =>
        left.completed_at.localeCompare(right.completed_at) ||
        left.id.localeCompare(right.id),
    );
  let state = value;
  let recoveredSessions = 0;
  for (const row of recoverable) {
    if (
      state.livingTown.recentSessionIds.includes(row.id) ||
      !Object.hasOwn(BIOME_BY_ID, row.biome)
    )
      continue;
    const recovered = advanceLivingTownAfterSession(state.livingTown, {
      biome: row.biome as BiomeId,
      minutes: row.focus_minutes,
      sessionId: row.id,
      completedAt: row.completed_at,
      taskTitle: row.task_title ?? undefined,
    });
    if (recovered.duplicate) continue;
    state = { ...state, livingTown: recovered.state };
    recoveredSessions += 1;
  }
  return { state, recoveredSessions };
}

async function readBoundJson(request: Request): Promise<unknown> {
  const announcedLength = request.headers.get('content-length');
  if (announcedLength) {
    const bytes = Number(announcedLength);
    if (!Number.isFinite(bytes) || bytes < 0) {
      throw new RequestBodyError('Invalid Content-Length header.');
    }
    if (bytes > MAX_WORLD_REQUEST_BYTES) {
      throw new RequestBodyError('World state request is too large.', 413);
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
      if (byteLength > MAX_WORLD_REQUEST_BYTES) {
        await reader.cancel();
        throw new RequestBodyError('World state request is too large.', 413);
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

export async function GET(request: Request) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser(request);
  } catch (error) {
    console.error('Unable to validate the world session.', error);
    return Response.json(
      { error: 'Your account session could not be checked right now.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (!user) {
    return Response.json(
      { error: 'Sign in to load your saved world.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await ensureSchema();
    await ensurePlayer(user);
    const row = await getD1()
      .prepare(
        'SELECT state_json, updated_at, revision FROM world_state WHERE user_id = ?',
      )
      .bind(user.userId)
      .first<WorldStateRow>();
    const storedState = parseStoredState(row?.state_json);
    const recovered = await recoverMissingTownSessions(
      user.userId,
      storedState,
    );
    return Response.json(
      {
        state: recovered.state,
        baseState: storedState,
        savedAt: row?.updated_at ?? null,
        revision: Number(row?.revision) || 0,
        recoveredSessions: recovered.recoveredSessions,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error('Unable to load world state.', error);
    const message =
      error instanceof StoredStateError
        ? 'Your saved world needs recovery and was left untouched. Please try again before making changes.'
        : 'Your saved world could not be loaded right now.';
    return Response.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function PUT(request: Request) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser(request);
  } catch (error) {
    console.error('Unable to validate the world session.', error);
    return Response.json(
      { error: 'Your account session could not be checked right now.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (!user) {
    return Response.json(
      { error: 'Sign in to save your world.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (
    !isSameOriginMutation(
      request,
      resolveApplicationOrigin(request.url, env.APP_ORIGIN),
      ['PUT'],
    )
  ) {
    return Response.json(
      { error: 'This request must come from the Moss & Minutes page.' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await readBoundJson(request);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    return Response.json(
      { error: 'World state request could not be read.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!isRecord(body) || !Object.hasOwn(body, 'state')) {
    return Response.json(
      { error: 'Expected a JSON object with a state property.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (!isRecord(body.state)) {
    return Response.json(
      { error: 'World state must be a JSON object.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const baseRevision = Number(body.baseRevision ?? 0);
  if (
    !Number.isSafeInteger(baseRevision) ||
    baseRevision < 0 ||
    baseRevision > 1_000_000_000 ||
    !isRecord(body.baseState)
  ) {
    return Response.json(
      { error: 'A valid world base revision and base state are required.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const mutationId = normalizeSessionId(body.mutationId);
  if (!mutationId) {
    return Response.json(
      { error: 'A valid world mutation identifier is required.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const state = normalizeWorldSystemState(body.state);
  const baseState = normalizeWorldSystemState(body.baseState);
  if (
    encoder.encode(JSON.stringify(state)).byteLength > MAX_WORLD_STATE_BYTES ||
    encoder.encode(JSON.stringify(baseState)).byteLength > MAX_WORLD_STATE_BYTES
  ) {
    return Response.json(
      { error: 'Normalized world state is too large to save.' },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await ensureSchema();
    await ensurePlayer(user);
    const unknownSessionIds = await findUnrecognizedSessionIds(
      user.userId,
      state.livingTown.recentSessionIds,
    );
    if (unknownSessionIds.length > 0) {
      return Response.json(
        {
          error:
            'This world contains an unfinished focus session. Finish syncing progress, then try again.',
          code: 'session_not_synced',
          retryable: true,
        },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }
    const requestedJson = JSON.stringify(state);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const appliedMutation = await getD1()
        .prepare(`SELECT revision, desired_state_json FROM world_mutations
          WHERE user_id = ? AND mutation_id = ?`)
        .bind(user.userId, mutationId)
        .first<WorldMutationRow>();
      const currentRow = await getD1()
        .prepare(
          'SELECT state_json, updated_at, revision FROM world_state WHERE user_id = ?',
        )
        .bind(user.userId)
        .first<WorldStateRow>();
      const currentRevision = Number(currentRow?.revision) || 0;
      const currentState = parseStoredState(currentRow?.state_json);
      const appliedDesired = appliedMutation
        ? parseStoredState(appliedMutation.desired_state_json)
        : null;
      const appliedDesiredJson = appliedDesired
        ? JSON.stringify(appliedDesired)
        : null;
      if (appliedDesiredJson === requestedJson) {
        return Response.json(
          {
            state: currentState,
            revision: currentRevision,
            merged: false,
            idempotent: true,
            mutationId,
          },
          { headers: NO_STORE_HEADERS },
        );
      }
      let nextState: WorldSystemState;
      let merged = false;
      try {
        const resolution = resolveWorldMutationState({
          baseState,
          desiredState: state,
          remoteState: currentState,
          baseRevision,
          remoteRevision: currentRevision,
          ...(appliedDesired ? { appliedDesiredState: appliedDesired } : {}),
        });
        nextState = resolution.state;
        merged = resolution.merged;
      } catch (error) {
        if (error instanceof WorldRebaseConflictError) {
          return Response.json(
            {
              error:
                'The same town action was completed somewhere else. Reload the saved world before making another change.',
              code: 'world_semantic_conflict',
              retryable: false,
              state: currentState,
              revision: currentRevision,
            },
            { status: 409, headers: NO_STORE_HEADERS },
          );
        }
        throw error;
      }
      const canonicalJson = JSON.stringify(nextState);
      if (encoder.encode(canonicalJson).byteLength > MAX_WORLD_STATE_BYTES) {
        return Response.json(
          { error: 'Merged world state is too large to save.' },
          { status: 413, headers: NO_STORE_HEADERS },
        );
      }
      const nextRevision = currentRevision + 1;
      const updatedAt = new Date().toISOString();
      const worldMutation = appliedMutation
        ? getD1()
            .prepare(`UPDATE world_state
              SET state_json = ?, updated_at = ?, revision = ?
              WHERE user_id = ? AND revision = ?
                AND EXISTS (SELECT 1 FROM world_mutations
                  WHERE user_id = ? AND mutation_id = ?
                    AND revision = ? AND desired_state_json = ?)`)
            .bind(
              canonicalJson,
              updatedAt,
              nextRevision,
              user.userId,
              currentRevision,
              user.userId,
              mutationId,
              appliedMutation.revision,
              appliedMutation.desired_state_json,
            )
        : currentRow
          ? getD1()
              .prepare(`UPDATE world_state
                SET state_json = ?, updated_at = ?, revision = ?
                WHERE user_id = ? AND revision = ?
                  AND NOT EXISTS (SELECT 1 FROM world_mutations
                    WHERE user_id = ? AND mutation_id = ?)`)
              .bind(
                canonicalJson,
                updatedAt,
                nextRevision,
                user.userId,
                currentRevision,
                user.userId,
                mutationId,
              )
          : getD1()
              .prepare(`INSERT INTO world_state
                (user_id, state_json, updated_at, revision)
                SELECT ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM world_mutations
                  WHERE user_id = ? AND mutation_id = ?)
                ON CONFLICT(user_id) DO NOTHING`)
              .bind(
                user.userId,
                canonicalJson,
                updatedAt,
                nextRevision,
                user.userId,
                mutationId,
              );
      const mutationLedger = appliedMutation
        ? getD1()
            .prepare(`UPDATE world_mutations
              SET revision = ?, desired_state_json = ?
              WHERE user_id = ? AND mutation_id = ?
                AND revision = ? AND desired_state_json = ?
                AND changes() = 1`)
            .bind(
              nextRevision,
              requestedJson,
              user.userId,
              mutationId,
              appliedMutation.revision,
              appliedMutation.desired_state_json,
            )
        : getD1()
            .prepare(`INSERT INTO world_mutations
              (user_id, mutation_id, revision, desired_state_json, created_at)
              SELECT ?, ?, ?, ?, ? WHERE changes() = 1
              ON CONFLICT(user_id, mutation_id) DO NOTHING`)
            .bind(
              user.userId,
              mutationId,
              nextRevision,
              requestedJson,
              updatedAt,
            );
      const results = await getD1().batch([worldMutation, mutationLedger]);
      if (!results[0]?.meta.changes || !results[1]?.meta.changes) continue;
      return Response.json(
        {
          state: nextState,
          revision: nextRevision,
          merged,
          mutationId,
        },
        { headers: NO_STORE_HEADERS },
      );
    }
    return Response.json(
      {
        error: 'Your world changed on another device. Please retry the save.',
        code: 'world_revision_conflict',
        retryable: true,
      },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error('Unable to save world state.', error);
    return Response.json(
      { error: 'Your world could not be saved right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
