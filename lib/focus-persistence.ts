import {
  advanceGuestProgressAfterSession,
  createDefaultGuestProgressState,
  normalizeGuestProgressState,
  type GuestProgressState,
} from '@/components/guest-progress';
import {
  normalizeWorldSystemState,
  type WorldSystemState,
} from '@/components/world-systems';
import { BIOME_BY_ID, type BiomeId } from '@/components/world-config';

export const ACTIVE_TIMER_STORAGE_KEY = 'moss-minutes-active-timer-v1';
export const PROGRESS_OUTBOX_STORAGE_KEY = 'moss-minutes-progress-outbox-v1';
export const WORLD_OUTBOX_STORAGE_KEY = 'moss-minutes-world-outbox-v1';
export const GUEST_IMPORT_SOURCE_STORAGE_KEY =
  'moss-minutes-guest-import-source-v1';
export const GUEST_IMPORT_REVISION_STORAGE_KEY =
  'moss-minutes-guest-import-revision-v1';

const MAX_DURATION_SECONDS = 10_800;
const DIRECT_SESSION_CAP = 96;
const AUXILIARY_MUTATION_CAP = 64;
const MAX_WORLD_REVISION = 1_000_000_000;

export type ActiveTimerStatus = 'running' | 'paused' | 'completing';

export type ActiveTimerSnapshot = {
  version: 1;
  sessionId: string;
  status: ActiveTimerStatus;
  durationSeconds: number;
  remainingSeconds: number;
  endAt: number | null;
  startedAt: number;
  biome: BiomeId;
  intention: string;
  tourMode: boolean;
  baseSessions: number;
};

export type ResolvedActiveTimer = ActiveTimerSnapshot & {
  remainingSeconds: number;
  status: ActiveTimerStatus;
};

export type ProgressOutboxItem = {
  id: string;
  accountScope: string;
  body: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  syncedRevision?: number;
};

export type PendingWorldMutation = {
  version: 1;
  accountScope: string;
  mutationId: string;
  baseRevision: number;
  baseState: WorldSystemState;
  desiredState: WorldSystemState;
  createdAt: number;
  attempts: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeInteger(value: unknown, minimum: number, maximum: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return minimum;
  return Math.min(maximum, Math.max(minimum, Math.round(number)));
}

function safeSessionId(value: unknown) {
  if (typeof value !== 'string') return '';
  const id = value.trim();
  return /^[a-z0-9][a-z0-9:_-]{0,79}$/i.test(id) ? id : '';
}

function safeStableId(value: unknown, maximum = 100) {
  if (typeof value !== 'string') return '';
  const id = value.trim();
  return id.length <= maximum && /^[a-z0-9][a-z0-9:_-]*$/i.test(id) ? id : '';
}

function safeIntention(value: unknown) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

function isBiome(value: unknown): value is BiomeId {
  return typeof value === 'string' && Object.hasOwn(BIOME_BY_ID, value);
}

export function persistenceScopeForUser(userId?: string | null) {
  const normalized = typeof userId === 'string' ? userId.trim() : '';
  return normalized ? `account:${normalized}` : 'guest';
}

export function scopedPersistenceStorageKey(base: string, scope: string) {
  const normalizedScope = scope.trim() || 'guest';
  return `${base}:${encodeURIComponent(normalizedScope)}`;
}

export function normalizeActiveTimerSnapshot(
  value: unknown,
): ActiveTimerSnapshot | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const sessionId = safeSessionId(value.sessionId);
  const status =
    value.status === 'running' ||
    value.status === 'paused' ||
    value.status === 'completing'
      ? value.status
      : null;
  if (!sessionId || !status || !isBiome(value.biome)) return null;
  const durationSeconds = safeInteger(
    value.durationSeconds,
    60,
    MAX_DURATION_SECONDS,
  );
  const remainingSeconds = safeInteger(
    value.remainingSeconds,
    0,
    durationSeconds,
  );
  const endAt =
    typeof value.endAt === 'number' && Number.isFinite(value.endAt)
      ? Math.max(0, Math.round(value.endAt))
      : null;
  if (status === 'running' && !endAt) return null;
  return {
    version: 1,
    sessionId,
    status,
    durationSeconds,
    remainingSeconds,
    endAt,
    startedAt: safeInteger(value.startedAt, 0, Number.MAX_SAFE_INTEGER),
    biome: value.biome,
    intention: safeIntention(value.intention),
    tourMode: value.tourMode === true,
    baseSessions: safeInteger(value.baseSessions, 0, 100_000),
  };
}

export function resolveActiveTimerSnapshot(
  value: unknown,
  now = Date.now(),
): ResolvedActiveTimer | null {
  const snapshot = normalizeActiveTimerSnapshot(value);
  if (!snapshot) return null;
  if (snapshot.status !== 'running' || snapshot.endAt === null) {
    return snapshot;
  }
  const remainingSeconds = Math.max(0, (snapshot.endAt - now) / 1000);
  return {
    ...snapshot,
    remainingSeconds,
    status: remainingSeconds <= 0 ? 'completing' : 'running',
  };
}

function outboxIdForBody(body: Record<string, unknown>) {
  if (body.kind === 'session') {
    const sessionId = safeSessionId(body.sessionId);
    return sessionId ? `session:${sessionId}` : '';
  }
  if (body.kind === 'secret' && typeof body.secretId === 'string') {
    return `secret:${body.secretId.slice(0, 40)}`;
  }
  if (body.kind === 'guest_import' && typeof body.sourceId === 'string') {
    return `guest-import:${body.sourceId.slice(0, 80)}`;
  }
  return '';
}

function compactSessionBody(body: Record<string, unknown>) {
  if (body.kind !== 'session') return body;
  const { worldState: _worldState, ...compact } = body;
  return compact;
}

function safeRollupSourceId(value: string) {
  const normalized = safeStableId(value, 62) || 'browser';
  return `outbox:${normalized}`.slice(0, 80);
}

function addSessionToRollup(
  state: GuestProgressState,
  body: Record<string, unknown>,
) {
  const sessionId = safeSessionId(body.sessionId);
  const biome = isBiome(body.biome) ? body.biome : 'meadow';
  const durationSeconds = safeInteger(body.durationSeconds, 60, 10_800);
  const dateKey =
    typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
      ? body.dateKey
      : new Date().toISOString().slice(0, 10);
  if (!sessionId) return state;
  return advanceGuestProgressAfterSession(state, {
    sessionId,
    biome,
    dateKey,
    durationSeconds,
    detailsBuilt: 24,
    completedAt:
      typeof body.completedAt === 'string'
        ? body.completedAt
        : `${dateKey}T12:00:00.000Z`,
    taskTitle: typeof body.taskTitle === 'string' ? body.taskTitle : undefined,
    townSummary:
      typeof body.townSummary === 'string' ? body.townSummary : undefined,
  }).state;
}

function compactProgressOutbox(
  items: ProgressOutboxItem[],
  now: number,
  accountScope: string,
  rollupSourceId: string,
) {
  const sessions = items.filter(({ body }) => body.kind === 'session');
  const sourceId = safeRollupSourceId(rollupSourceId);
  const rollupId = `guest-import:${sourceId}`;
  const existingRollup = items.find(({ id }) => id === rollupId);
  if (sessions.length <= DIRECT_SESSION_CAP) {
    const sessionIds = new Set(sessions.map(({ id }) => id));
    const auxiliary = items
      .filter(({ id }) => !sessionIds.has(id) && id !== rollupId)
      .slice(-(AUXILIARY_MUTATION_CAP - (existingRollup ? 1 : 0)));
    return [
      ...sessions,
      ...auxiliary,
      ...(existingRollup ? [existingRollup] : []),
    ].sort((left, right) => left.createdAt - right.createdAt);
  }

  // An attempted request may have committed before its response was lost. Keep
  // those sessions as exact-ID retries; only compact requests that have never
  // crossed the network boundary.
  const compactableSessions = sessions.filter(({ attempts }) => attempts === 0);
  const compactCount = Math.min(
    compactableSessions.length,
    sessions.length - DIRECT_SESSION_CAP,
  );
  const compactedSessionIds = new Set(
    compactableSessions.slice(0, compactCount).map(({ id }) => id),
  );
  const compactedSessions = sessions.filter(({ id }) =>
    compactedSessionIds.has(id),
  );
  const directSessions = sessions.filter(
    ({ id }) => !compactedSessionIds.has(id),
  );
  if (compactedSessions.length === 0) {
    const sessionIds = new Set(sessions.map(({ id }) => id));
    const auxiliary = items
      .filter(({ id }) => !sessionIds.has(id) && id !== rollupId)
      .slice(-(AUXILIARY_MUTATION_CAP - (existingRollup ? 1 : 0)));
    return [
      ...sessions,
      ...auxiliary,
      ...(existingRollup ? [existingRollup] : []),
    ].sort((left, right) => left.createdAt - right.createdAt);
  }
  let state = existingRollup?.body.state
    ? normalizeGuestProgressState(existingRollup.body.state)
    : createDefaultGuestProgressState();
  for (const item of compactedSessions) {
    state = addSessionToRollup(state, item.body);
  }
  const previousRevision = safeInteger(
    existingRollup?.body.revision,
    0,
    Number.MAX_SAFE_INTEGER - 1,
  );
  const rollup: ProgressOutboxItem = {
    id: rollupId,
    accountScope,
    body: {
      kind: 'guest_import',
      compactedOutbox: true,
      sourceId,
      revision: guestImportRevision(state, previousRevision, now),
      state,
    },
    createdAt: Math.min(
      existingRollup?.createdAt ?? now,
      ...compactedSessions.map(({ createdAt }) => createdAt),
    ),
    attempts: existingRollup?.attempts ?? 0,
    ...(existingRollup?.syncedRevision !== undefined
      ? { syncedRevision: existingRollup.syncedRevision }
      : {}),
  };
  const sessionIds = new Set(sessions.map(({ id }) => id));
  const auxiliary = items
    .filter(({ id }) => !sessionIds.has(id) && id !== rollupId)
    .slice(-AUXILIARY_MUTATION_CAP + 1);
  return [...directSessions, ...auxiliary, rollup].sort(
    (left, right) => left.createdAt - right.createdAt,
  );
}

export function normalizeProgressOutbox(
  value: unknown,
  now = Date.now(),
  accountScope = 'guest',
  rollupSourceId = 'browser',
): ProgressOutboxItem[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, ProgressOutboxItem>();
  for (const candidate of value) {
    if (!isRecord(candidate) || !isRecord(candidate.body)) continue;
    const id = outboxIdForBody(candidate.body);
    if (!id) continue;
    const candidateScope =
      typeof candidate.accountScope === 'string'
        ? candidate.accountScope
        : accountScope === 'guest'
          ? 'guest'
          : '';
    if (candidateScope !== accountScope) continue;
    const createdAt = Math.min(
      now,
      safeInteger(candidate.createdAt, 0, Number.MAX_SAFE_INTEGER),
    );
    const normalized = {
      id,
      accountScope,
      body: compactSessionBody(candidate.body),
      createdAt,
      attempts: safeInteger(candidate.attempts, 0, 10_000),
      ...(candidate.syncedRevision !== undefined
        ? {
            syncedRevision: safeInteger(
              candidate.syncedRevision,
              0,
              Number.MAX_SAFE_INTEGER,
            ),
          }
        : {}),
    };
    const previous = byId.get(id);
    if (!previous || normalized.createdAt >= previous.createdAt) {
      byId.set(id, normalized);
    }
  }
  return compactProgressOutbox(
    [...byId.values()].sort((left, right) => left.createdAt - right.createdAt),
    now,
    accountScope,
    rollupSourceId,
  );
}

export function enqueueProgressMutation(
  outbox: ProgressOutboxItem[],
  body: Record<string, unknown>,
  now = Date.now(),
  accountScope = 'guest',
  rollupSourceId = 'browser',
) {
  const compactBody = compactSessionBody(body);
  const id = outboxIdForBody(compactBody);
  if (!id)
    return normalizeProgressOutbox(outbox, now, accountScope, rollupSourceId);
  return normalizeProgressOutbox(
    [
      ...outbox.filter((item) => item.id !== id),
      { id, accountScope, body: compactBody, createdAt: now, attempts: 0 },
    ],
    now,
    accountScope,
    rollupSourceId,
  );
}

export function markProgressMutationAttempt(
  outbox: ProgressOutboxItem[],
  id: string,
) {
  return outbox.map((item) =>
    item.id === id ? { ...item, attempts: item.attempts + 1 } : item,
  );
}

export function isProgressMutationPending(item: ProgressOutboxItem) {
  if (item.body.kind !== 'guest_import' || item.body.compactedOutbox !== true)
    return true;
  return (
    (item.syncedRevision ?? 0) <
    safeInteger(item.body.revision, 0, Number.MAX_SAFE_INTEGER)
  );
}

export function markProgressMutationSynced(
  outbox: ProgressOutboxItem[],
  id: string,
) {
  return outbox.map((item) =>
    item.id === id && item.body.compactedOutbox === true
      ? {
          ...item,
          syncedRevision: safeInteger(
            item.body.revision,
            0,
            Number.MAX_SAFE_INTEGER,
          ),
        }
      : item,
  );
}

export function removeProgressMutation(
  outbox: ProgressOutboxItem[],
  id: string,
) {
  return outbox.filter((item) => item.id !== id);
}

export function guestImportRevision(
  value: {
    profile: {
      xp: number;
      totalSessions: number;
      totalMinutes: number;
      totalDetails: number;
      secretsFound: string[];
    };
  },
  previousRevision = 0,
  now = Date.now(),
) {
  const profile = value.profile;
  const contentRevision =
    safeInteger(profile.xp, 0, 100_000_000) * 1_000_000 +
    safeInteger(profile.totalSessions, 0, 100_000) * 10_000 +
    safeInteger(profile.totalMinutes, 0, 10_000_000) * 10 +
    safeInteger(profile.totalDetails, 0, 10_000_000) +
    Math.min(
      99,
      Array.isArray(profile.secretsFound) ? profile.secretsFound.length : 0,
    );
  // Content is append-only, so it provides a deterministic ordering even when
  // two updates are created in the same millisecond. Existing timestamp-based
  // revisions remain monotonic through the previousRevision branch.
  void now;
  return Math.max(
    1,
    safeInteger(previousRevision, 0, Number.MAX_SAFE_INTEGER - 1) + 1,
    contentRevision,
  );
}

function earlierDate(first?: string, second?: string) {
  if (!first) return second;
  if (!second) return first;
  return first <= second ? first : second;
}

function laterDate(first?: string, second?: string) {
  if (!first) return second;
  if (!second) return first;
  return first >= second ? first : second;
}

function mergeProgressItems<T extends { id: string }>(
  primary: T[],
  addition: T[],
  merge: (first: T, second: T) => T,
) {
  const byId = new Map(primary.map((item) => [item.id, item]));
  for (const item of addition) {
    const current = byId.get(item.id);
    byId.set(item.id, current ? merge(current, item) : item);
  }
  return [...byId.values()];
}

/** Monotonic and idempotent: progress can only move forward. */
export function mergeWorldSystemStates(
  primaryValue: unknown,
  additionValue: unknown,
  preferAdditionSettings = false,
): WorldSystemState {
  const primary = normalizeWorldSystemState(primaryValue);
  const addition = normalizeWorldSystemState(additionValue);
  const preferred = preferAdditionSettings ? addition : primary;
  const primaryTown = primary.livingTown;
  const additionTown = addition.livingTown;
  const decorations = [...primary.decorations];
  const decorationIds = new Set(decorations.map(({ id }) => id));
  const occupiedPlots = new Set(
    decorations.map(({ biome, slot }) => `${biome}:${slot}`),
  );
  for (const decoration of addition.decorations) {
    const plot = `${decoration.biome}:${decoration.slot}`;
    if (decorationIds.has(decoration.id) || occupiedPlots.has(plot)) continue;
    decorations.push(decoration);
    decorationIds.add(decoration.id);
    occupiedPlots.add(plot);
  }
  const settlements = primaryTown.settlements.map((first) => {
    const second = additionTown.settlements.find(
      ({ biome }) => biome === first.biome,
    );
    if (!second) return first;
    const richer =
      second.stage > first.stage ||
      (second.stage === first.stage && second.progress > first.progress)
        ? second
        : first;
    return {
      ...richer,
      sessions: Math.max(first.sessions, second.sessions),
      minutes: Math.max(first.minutes, second.minutes),
    };
  });
  const ecology = primaryTown.ecology.map((first) => {
    const second = additionTown.ecology.find(
      ({ biome }) => biome === first.biome,
    );
    return second
      ? {
          biome: first.biome,
          flora: Math.max(first.flora, second.flora),
          fauna: Math.max(first.fauna, second.fauna),
          harmony: Math.max(first.harmony, second.harmony),
        }
      : first;
  });
  const chronicle = [...primaryTown.chronicle, ...additionTown.chronicle]
    .filter(
      (entry, index, values) =>
        values.findIndex(({ id }) => id === entry.id) === index,
    )
    .sort((first, second) => first.at.localeCompare(second.at));
  // Consumable balances are never max-merged. Without a known common base,
  // choosing the primary balance is the only idempotent option that cannot
  // turn a purchased blueprint into a free unlock.
  const resources = primaryTown.resources;

  return normalizeWorldSystemState({
    cofocusEnabled: preferred.cofocusEnabled,
    season: preferred.season,
    weatherMemory: preferred.weatherMemory,
    wildlifeSeen: [
      ...new Set([...primary.wildlifeSeen, ...addition.wildlifeSeen]),
    ],
    decorations,
    livingTown: {
      version: 1,
      resources,
      settlements,
      bonds: mergeProgressItems(
        primaryTown.bonds,
        additionTown.bonds,
        (first, second) => ({
          id: first.id,
          xp: Math.max(first.xp, second.xp),
          ...(laterDate(first.lastTalkAt, second.lastTalkAt)
            ? { lastTalkAt: laterDate(first.lastTalkAt, second.lastTalkAt) }
            : {}),
        }),
      ),
      quests: mergeProgressItems(
        primaryTown.quests,
        additionTown.quests,
        (first, second) => ({
          id: first.id,
          progress: Math.max(first.progress, second.progress),
          claimed: first.claimed || second.claimed,
          pinned: preferAdditionSettings ? second.pinned : first.pinned,
        }),
      ),
      ecology,
      blueprints: mergeProgressItems(
        primaryTown.blueprints,
        additionTown.blueprints,
        (first, second) => ({
          id: first.id,
          piecesBuilt: Math.max(first.piecesBuilt, second.piecesBuilt),
          startedAt: earlierDate(first.startedAt, second.startedAt) as string,
          ...(laterDate(first.completedAt, second.completedAt)
            ? { completedAt: laterDate(first.completedAt, second.completedAt) }
            : {}),
        }),
      ),
      continentalWorks: mergeProgressItems(
        primaryTown.continentalWorks,
        additionTown.continentalWorks,
        (first, second) => ({
          id: first.id,
          piecesBuilt: Math.max(first.piecesBuilt, second.piecesBuilt),
          startedAt: earlierDate(first.startedAt, second.startedAt) as string,
          ...(laterDate(first.completedAt, second.completedAt)
            ? { completedAt: laterDate(first.completedAt, second.completedAt) }
            : {}),
        }),
      ),
      commissions: mergeProgressItems(
        primaryTown.commissions,
        additionTown.commissions,
        (first, second) => ({
          id: first.id,
          progress: Math.max(first.progress, second.progress),
          acceptedAt: earlierDate(
            first.acceptedAt,
            second.acceptedAt,
          ) as string,
          claimed: first.claimed || second.claimed,
          ...(laterDate(first.claimedAt, second.claimedAt)
            ? { claimedAt: laterDate(first.claimedAt, second.claimedAt) }
            : {}),
        }),
      ),
      hotspots: mergeProgressItems(
        primaryTown.hotspots,
        additionTown.hotspots,
        (first, second) => ({
          id: first.id,
          visits: Math.max(first.visits, second.visits),
          firstVisitedAt: earlierDate(
            first.firstVisitedAt,
            second.firstVisitedAt,
          ) as string,
          lastVisitedAt: laterDate(
            first.lastVisitedAt,
            second.lastVisitedAt,
          ) as string,
        }),
      ),
      expeditions: mergeProgressItems(
        primaryTown.expeditions,
        additionTown.expeditions,
        (first, second) => ({
          id: first.id,
          stepsCompleted: Math.max(first.stepsCompleted, second.stepsCompleted),
          startedAt: earlierDate(first.startedAt, second.startedAt) as string,
          ...(laterDate(first.completedAt, second.completedAt)
            ? { completedAt: laterDate(first.completedAt, second.completedAt) }
            : {}),
        }),
      ),
      unlocks: [...new Set([...primaryTown.unlocks, ...additionTown.unlocks])],
      chronicle,
      recentSessionIds: [
        ...new Set([
          ...primaryTown.recentSessionIds,
          ...additionTown.recentSessionIds,
        ]),
      ],
    },
  });
}

/**
 * Imports only additions made by one guest-browser source. Account settings and
 * removals remain authoritative, and resource gains are replayed exactly once
 * from that source's previously acknowledged snapshot.
 */
export function mergeGuestWorldImport(
  previousSourceValue: unknown,
  nextSourceValue: unknown,
  canonicalValue: unknown,
): WorldSystemState {
  const previousSource = normalizeWorldSystemState(previousSourceValue);
  const nextSource = normalizeWorldSystemState(nextSourceValue);
  const canonical = normalizeWorldSystemState(canonicalValue);
  const merged = mergeWorldSystemStates(canonical, nextSource);
  const previousDecorationIds = new Set(
    previousSource.decorations.map(({ id }) => id),
  );
  const decorations = [...canonical.decorations];
  const decorationIds = new Set(decorations.map(({ id }) => id));
  const occupiedPlots = new Set(
    decorations.map(({ biome, slot }) => `${biome}:${slot}`),
  );
  for (const decoration of nextSource.decorations) {
    if (previousDecorationIds.has(decoration.id)) continue;
    const plot = `${decoration.biome}:${decoration.slot}`;
    if (decorationIds.has(decoration.id) || occupiedPlots.has(plot)) continue;
    decorations.push(decoration);
    decorationIds.add(decoration.id);
    occupiedPlots.add(plot);
  }
  const resources = Object.fromEntries(
    Object.keys(canonical.livingTown.resources).map((resource) => {
      const id = resource as keyof typeof canonical.livingTown.resources;
      const sourceGain = Math.max(
        0,
        nextSource.livingTown.resources[id] -
          previousSource.livingTown.resources[id],
      );
      return [id, canonical.livingTown.resources[id] + sourceGain];
    }),
  );
  return normalizeWorldSystemState({
    ...merged,
    cofocusEnabled: canonical.cofocusEnabled,
    season: canonical.season,
    weatherMemory: canonical.weatherMemory,
    decorations,
    livingTown: {
      ...merged.livingTown,
      resources,
    },
  });
}

/**
 * A GET may reconstruct session-built town progress that was absent from the
 * stored snapshot. Treat that reconstruction as authoritative for consumable
 * resources while retaining pending local settings and richer monotonic state.
 */
export function mergeRecoveredWorldWithPending(
  recoveredValue: unknown,
  pendingValue: unknown,
) {
  return mergeWorldSystemStates(recoveredValue, pendingValue, true);
}

function numericDelta(base: number, desired: number, remote: number) {
  return remote + (desired - base);
}

function settingChanged(first: unknown, second: unknown) {
  return JSON.stringify(first) !== JSON.stringify(second);
}

export class WorldRebaseConflictError extends Error {
  constructor() {
    super('The same world action was changed on another device.');
    this.name = 'WorldRebaseConflictError';
  }
}

function hasOverlappingAdditions(
  baseIds: Iterable<string>,
  desiredIds: Iterable<string>,
  remoteIds: Iterable<string>,
) {
  const base = new Set(baseIds);
  const localAdds = new Set([...desiredIds].filter((id) => !base.has(id)));
  return [...remoteIds].some((id) => !base.has(id) && localAdds.has(id));
}

/**
 * Replays the local difference between a known base and desired snapshot over
 * the latest remote snapshot. Unlike snapshot max-merging, this preserves both
 * concurrent earnings and consumable spending.
 */
export function rebaseWorldSystemState(
  baseValue: unknown,
  desiredValue: unknown,
  remoteValue: unknown,
): WorldSystemState {
  const base = normalizeWorldSystemState(baseValue);
  const desired = normalizeWorldSystemState(desiredValue);
  const remote = normalizeWorldSystemState(remoteValue);
  const baseTown = base.livingTown;
  const desiredTown = desired.livingTown;
  const remoteTown = remote.livingTown;
  const byId = <T extends { id: string }>(items: T[]) =>
    new Map(items.map((item) => [item.id, item]));

  const overlappingSemanticAction =
    hasOverlappingAdditions(
      baseTown.blueprints.map(({ id }) => id),
      desiredTown.blueprints.map(({ id }) => id),
      remoteTown.blueprints.map(({ id }) => id),
    ) ||
    hasOverlappingAdditions(
      baseTown.continentalWorks.map(({ id }) => id),
      desiredTown.continentalWorks.map(({ id }) => id),
      remoteTown.continentalWorks.map(({ id }) => id),
    ) ||
    hasOverlappingAdditions(
      baseTown.expeditions.map(({ id }) => id),
      desiredTown.expeditions.map(({ id }) => id),
      remoteTown.expeditions.map(({ id }) => id),
    ) ||
    hasOverlappingAdditions(
      baseTown.recentSessionIds,
      desiredTown.recentSessionIds,
      remoteTown.recentSessionIds,
    ) ||
    desiredTown.quests.some((item) => {
      const baseItem = baseTown.quests.find(({ id }) => id === item.id);
      const remoteItem = remoteTown.quests.find(({ id }) => id === item.id);
      return item.claimed && !baseItem?.claimed && remoteItem?.claimed;
    }) ||
    desiredTown.commissions.some((item) => {
      const baseItem = baseTown.commissions.find(({ id }) => id === item.id);
      const remoteItem = remoteTown.commissions.find(
        ({ id }) => id === item.id,
      );
      return item.claimed && !baseItem?.claimed && remoteItem?.claimed;
    }) ||
    desiredTown.hotspots.some((item) => {
      const baseItem = baseTown.hotspots.find(({ id }) => id === item.id);
      const remoteItem = remoteTown.hotspots.find(({ id }) => id === item.id);
      return item.visits > 0 && !baseItem && Boolean(remoteItem?.visits);
    });
  if (overlappingSemanticAction) throw new WorldRebaseConflictError();

  const resources = Object.fromEntries(
    Object.keys(remoteTown.resources).map((resource) => {
      const id = resource as keyof typeof remoteTown.resources;
      const rebased = numericDelta(
        baseTown.resources[id],
        desiredTown.resources[id],
        remoteTown.resources[id],
      );
      if (rebased < 0) throw new WorldRebaseConflictError();
      return [id, rebased];
    }),
  );
  const settlements = remoteTown.settlements.map((remoteItem) => {
    const desiredItem = desiredTown.settlements.find(
      ({ biome }) => biome === remoteItem.biome,
    ) as typeof remoteItem;
    const richer =
      desiredItem.stage > remoteItem.stage ||
      (desiredItem.stage === remoteItem.stage &&
        desiredItem.progress > remoteItem.progress)
        ? desiredItem
        : remoteItem;
    return {
      ...richer,
      sessions: Math.max(remoteItem.sessions, desiredItem.sessions),
      minutes: Math.max(remoteItem.minutes, desiredItem.minutes),
    };
  });
  const ecology = remoteTown.ecology.map((remoteItem) => {
    const desiredItem = desiredTown.ecology.find(
      ({ biome }) => biome === remoteItem.biome,
    ) as typeof remoteItem;
    return {
      biome: remoteItem.biome,
      flora: Math.max(remoteItem.flora, desiredItem.flora),
      fauna: Math.max(remoteItem.fauna, desiredItem.fauna),
      harmony: Math.max(remoteItem.harmony, desiredItem.harmony),
    };
  });

  const baseDecorations = byId(base.decorations);
  const desiredDecorations = byId(desired.decorations);
  const locallyRemovedDecorations = new Set(
    [...baseDecorations.keys()].filter((id) => !desiredDecorations.has(id)),
  );
  const decorations = remote.decorations.filter(
    ({ id }) => !locallyRemovedDecorations.has(id),
  );
  const decorationIds = new Set(decorations.map(({ id }) => id));
  const occupiedPlots = new Set(
    decorations.map(({ biome, slot }) => `${biome}:${slot}`),
  );
  for (const decoration of desired.decorations) {
    if (baseDecorations.has(decoration.id)) continue;
    const plot = `${decoration.biome}:${decoration.slot}`;
    if (decorationIds.has(decoration.id) || occupiedPlots.has(plot)) continue;
    decorations.push(decoration);
    decorationIds.add(decoration.id);
    occupiedPlots.add(plot);
  }

  const bonds = mergeProgressItems(
    remoteTown.bonds,
    desiredTown.bonds,
    (remoteItem, desiredItem) => ({
      id: remoteItem.id,
      xp: Math.max(remoteItem.xp, desiredItem.xp),
      ...(laterDate(remoteItem.lastTalkAt, desiredItem.lastTalkAt)
        ? {
            lastTalkAt: laterDate(
              remoteItem.lastTalkAt,
              desiredItem.lastTalkAt,
            ),
          }
        : {}),
    }),
  );

  const quests = mergeProgressItems(
    remoteTown.quests,
    desiredTown.quests,
    (remoteItem, desiredItem) => ({
      id: remoteItem.id,
      progress: Math.max(remoteItem.progress, desiredItem.progress),
      claimed: remoteItem.claimed || desiredItem.claimed,
      pinned:
        desiredItem.pinned !==
        (baseTown.quests.find(({ id }) => id === desiredItem.id)?.pinned ??
          false)
          ? desiredItem.pinned
          : remoteItem.pinned,
    }),
  );

  const maxProgressItems = <T extends { id: string }>(
    desiredItems: T[],
    remoteItems: T[],
    progressKey: keyof T,
  ) => {
    const desiredItemsById = byId(desiredItems);
    const remoteItemsById = byId(remoteItems);
    return [
      ...new Set([...remoteItemsById.keys(), ...desiredItemsById.keys()]),
    ].flatMap((id) => {
      const desiredItem = desiredItemsById.get(id);
      const remoteItem = remoteItemsById.get(id);
      if (!desiredItem) return remoteItem ? [remoteItem] : [];
      const next = {
        ...(remoteItem ?? desiredItem),
        [progressKey]: Math.max(
          Number(remoteItem?.[progressKey] ?? 0),
          Number(desiredItem[progressKey]),
        ),
      };
      return [next as T];
    });
  };

  const blueprints = maxProgressItems(
    desiredTown.blueprints,
    remoteTown.blueprints,
    'piecesBuilt',
  );
  const continentalWorks = maxProgressItems(
    desiredTown.continentalWorks,
    remoteTown.continentalWorks,
    'piecesBuilt',
  );
  const commissions = maxProgressItems(
    desiredTown.commissions,
    remoteTown.commissions,
    'progress',
  ).map((item) => {
    const baseItem = baseTown.commissions.find(({ id }) => id === item.id);
    const desiredItem = desiredTown.commissions.find(
      ({ id }) => id === item.id,
    );
    const remoteItem = remoteTown.commissions.find(({ id }) => id === item.id);
    if (!desiredItem || !remoteItem) return item;
    return {
      ...item,
      claimed:
        desiredItem.claimed !== (baseItem?.claimed ?? false)
          ? desiredItem.claimed
          : remoteItem.claimed,
      ...(laterDate(remoteItem.claimedAt, desiredItem.claimedAt)
        ? { claimedAt: laterDate(remoteItem.claimedAt, desiredItem.claimedAt) }
        : {}),
    };
  });
  const hotspots = maxProgressItems(
    desiredTown.hotspots,
    remoteTown.hotspots,
    'visits',
  );
  const expeditions = maxProgressItems(
    desiredTown.expeditions,
    remoteTown.expeditions,
    'stepsCompleted',
  );

  const localChronicleIds = new Set(baseTown.chronicle.map(({ id }) => id));
  const chronicle = [
    ...remoteTown.chronicle,
    ...desiredTown.chronicle.filter(({ id }) => !localChronicleIds.has(id)),
  ]
    .filter(
      (entry, index, values) =>
        values.findIndex(({ id }) => id === entry.id) === index,
    )
    .sort((first, second) => first.at.localeCompare(second.at));
  const baseSessionIds = new Set(baseTown.recentSessionIds);

  return normalizeWorldSystemState({
    cofocusEnabled:
      desired.cofocusEnabled !== base.cofocusEnabled
        ? desired.cofocusEnabled
        : remote.cofocusEnabled,
    season: desired.season !== base.season ? desired.season : remote.season,
    weatherMemory: settingChanged(base.weatherMemory, desired.weatherMemory)
      ? desired.weatherMemory
      : remote.weatherMemory,
    wildlifeSeen: [
      ...new Set([
        ...remote.wildlifeSeen,
        ...desired.wildlifeSeen.filter((id) => !base.wildlifeSeen.includes(id)),
      ]),
    ],
    decorations,
    livingTown: {
      version: 1,
      resources,
      settlements,
      bonds,
      quests,
      ecology,
      blueprints,
      continentalWorks,
      commissions,
      hotspots,
      expeditions,
      unlocks: [
        ...new Set([
          ...remoteTown.unlocks,
          ...desiredTown.unlocks.filter((id) => !baseTown.unlocks.includes(id)),
        ]),
      ],
      chronicle,
      recentSessionIds: [
        ...new Set([
          ...remoteTown.recentSessionIds,
          ...desiredTown.recentSessionIds.filter(
            (id) => !baseSessionIds.has(id),
          ),
        ]),
      ],
    },
  });
}

export function resolveWorldMutationState({
  baseState: baseValue,
  desiredState: desiredValue,
  remoteState: remoteValue,
  baseRevision,
  remoteRevision,
  appliedDesiredState,
}: {
  baseState: unknown;
  desiredState: unknown;
  remoteState: unknown;
  baseRevision: number;
  remoteRevision: number;
  appliedDesiredState?: unknown;
}) {
  const baseState = normalizeWorldSystemState(baseValue);
  const desiredState = normalizeWorldSystemState(desiredValue);
  const remoteState = normalizeWorldSystemState(remoteValue);
  if (appliedDesiredState !== undefined) {
    const appliedDesired = normalizeWorldSystemState(appliedDesiredState);
    if (JSON.stringify(appliedDesired) === JSON.stringify(desiredState)) {
      return { state: remoteState, idempotent: true, merged: false };
    }
    return {
      state: rebaseWorldSystemState(appliedDesired, desiredState, remoteState),
      idempotent: false,
      merged: true,
    };
  }
  if (
    remoteRevision !== baseRevision ||
    JSON.stringify(remoteState) !== JSON.stringify(baseState)
  ) {
    return {
      state: rebaseWorldSystemState(baseState, desiredState, remoteState),
      idempotent: false,
      merged: true,
    };
  }
  return { state: desiredState, idempotent: false, merged: false };
}

export function normalizePendingWorldMutation(
  value: unknown,
  accountScope: string,
): PendingWorldMutation | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    value.accountScope !== accountScope ||
    !safeStableId(value.mutationId, 100) ||
    !isRecord(value.baseState) ||
    !isRecord(value.desiredState)
  )
    return null;
  return {
    version: 1,
    accountScope,
    mutationId: safeStableId(value.mutationId, 100),
    baseRevision: safeInteger(value.baseRevision, 0, MAX_WORLD_REVISION),
    baseState: normalizeWorldSystemState(value.baseState),
    desiredState: normalizeWorldSystemState(value.desiredState),
    createdAt: safeInteger(value.createdAt, 0, Number.MAX_SAFE_INTEGER),
    attempts: safeInteger(value.attempts, 0, 10_000),
  };
}

export function createPendingWorldMutation({
  accountScope,
  baseRevision,
  baseState,
  desiredState,
  mutationId,
  now = Date.now(),
}: {
  accountScope: string;
  baseRevision: number;
  baseState: unknown;
  desiredState: unknown;
  mutationId: string;
  now?: number;
}): PendingWorldMutation {
  return {
    version: 1,
    accountScope,
    mutationId: safeStableId(mutationId, 100) || `world:${now}`,
    baseRevision: safeInteger(baseRevision, 0, MAX_WORLD_REVISION),
    baseState: normalizeWorldSystemState(baseState),
    desiredState: normalizeWorldSystemState(desiredState),
    createdAt: safeInteger(now, 0, Number.MAX_SAFE_INTEGER),
    attempts: 0,
  };
}

export function markWorldMutationAttempt(value: PendingWorldMutation) {
  return { ...value, attempts: Math.min(10_000, value.attempts + 1) };
}
