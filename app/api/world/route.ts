import { getCurrentUser } from '@/app/auth';
import { normalizeWorldSystemState } from '@/components/world-systems';
import { getD1 } from '@/db';

export const dynamic = 'force-dynamic';

const MAX_INPUT_BYTES = 64 * 1024;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<typeof getCurrentUser>>
>;
type WorldStateRow = { state_json: string };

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
    return normalizeWorldSystemState(null);
  }
}

async function readBoundJson(request: Request): Promise<unknown> {
  const announcedLength = request.headers.get('content-length');
  if (announcedLength) {
    const bytes = Number(announcedLength);
    if (Number.isFinite(bytes) && bytes > MAX_INPUT_BYTES) {
      throw new RequestBodyError(
        'World state is too large. Keep the request under 64 KB.',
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
      if (byteLength > MAX_INPUT_BYTES) {
        await reader.cancel();
        throw new RequestBodyError(
          'World state is too large. Keep the request under 64 KB.',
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

export async function GET(request: Request) {
  const user = await getCurrentUser(request);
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
      .prepare('SELECT state_json FROM world_state WHERE user_id = ?')
      .bind(user.userId)
      .first<WorldStateRow>();
    return Response.json(
      { state: parseStoredState(row?.state_json) },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error('Unable to load world state.', error);
    return Response.json(
      { error: 'Your saved world could not be loaded right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) {
    return Response.json(
      { error: 'Sign in to save your world.' },
      { status: 401, headers: NO_STORE_HEADERS },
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

  const state = normalizeWorldSystemState(body.state);
  const canonicalJson = JSON.stringify(state);
  if (encoder.encode(canonicalJson).byteLength > MAX_INPUT_BYTES) {
    return Response.json(
      { error: 'Normalized world state is too large to save.' },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await ensureSchema();
    await ensurePlayer(user);
    const updatedAt = new Date().toISOString();
    await getD1()
      .prepare(`INSERT INTO world_state (user_id, state_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        state_json = excluded.state_json,
        updated_at = excluded.updated_at`)
      .bind(user.userId, canonicalJson, updatedAt)
      .run();
    return Response.json({ state }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('Unable to save world state.', error);
    return Response.json(
      { error: 'Your world could not be saved right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
