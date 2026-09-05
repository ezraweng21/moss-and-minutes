import assert from 'node:assert/strict';
import test from 'node:test';

import { ALL_TOWN_BLUEPRINTS } from '../components/living-town';
import { createDefaultWorldSystemState } from '../components/world-systems';
import {
  createPendingWorldMutation,
  enqueueProgressMutation,
  guestImportRevision,
  isProgressMutationPending,
  markProgressMutationAttempt,
  markProgressMutationSynced,
  markWorldMutationAttempt,
  mergeGuestWorldImport,
  mergeRecoveredWorldWithPending,
  normalizeProgressOutbox,
  normalizePendingWorldMutation,
  persistenceScopeForUser,
  rebaseWorldSystemState,
  removeProgressMutation,
  resolveWorldMutationState,
  resolveActiveTimerSnapshot,
  scopedPersistenceStorageKey,
  WorldRebaseConflictError,
} from '../lib/focus-persistence';

const NOW = 1_800_000_000_000;

function timer(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    sessionId: 'session:durable-one',
    status: 'running',
    durationSeconds: 1_500,
    remainingSeconds: 1_500,
    endAt: NOW + 600_000,
    startedAt: NOW - 900_000,
    biome: 'coastal',
    intention: 'Draft the harbor chapter',
    tourMode: false,
    baseSessions: 37,
    ...overrides,
  };
}

void test('running timers restore from their wall-clock deadline', () => {
  const restored = resolveActiveTimerSnapshot(timer(), NOW);
  assert.equal(restored?.status, 'running');
  assert.equal(restored?.remainingSeconds, 600);
  assert.equal(restored?.sessionId, 'session:durable-one');
  assert.equal(restored?.biome, 'coastal');
  assert.equal(restored?.baseSessions, 37);
});

void test('persistence keys and payloads remain isolated by exact account identity', () => {
  const guestScope = persistenceScopeForUser(null);
  const firstScope = persistenceScopeForUser('google-user-a');
  const secondScope = persistenceScopeForUser('google-user-b');
  assert.equal(guestScope, 'guest');
  assert.notEqual(firstScope, secondScope);
  assert.notEqual(
    scopedPersistenceStorageKey('timer', firstScope),
    scopedPersistenceStorageKey('timer', secondScope),
  );
  const firstOutbox = enqueueProgressMutation(
    [],
    { kind: 'session', sessionId: 'session:owned-a' },
    NOW,
    firstScope,
  );
  assert.equal(
    normalizeProgressOutbox(firstOutbox, NOW, secondScope).length,
    0,
  );
  assert.equal(
    normalizeProgressOutbox(
      firstOutbox.map(({ accountScope: _scope, ...item }) => item),
      NOW,
      firstScope,
    ).length,
    0,
  );
  assert.equal(
    normalizeProgressOutbox(
      firstOutbox.map(({ accountScope: _scope, ...item }) => item),
      NOW,
      guestScope,
    ).length,
    1,
  );
});

void test('expired and paused timers restore without completing twice', () => {
  const expired = resolveActiveTimerSnapshot(timer({ endAt: NOW - 1 }), NOW);
  const paused = resolveActiveTimerSnapshot(
    timer({ status: 'paused', endAt: null, remainingSeconds: 321 }),
    NOW,
  );
  assert.equal(expired?.status, 'completing');
  assert.equal(expired?.remainingSeconds, 0);
  assert.equal(paused?.status, 'paused');
  assert.equal(paused?.remainingSeconds, 321);
  assert.equal(
    resolveActiveTimerSnapshot(timer({ biome: 'unknown' }), NOW),
    null,
  );
});

void test('the offline outbox deduplicates idempotent mutations and tracks retries', () => {
  const session = {
    kind: 'session',
    sessionId: 'session:durable-one',
    durationSeconds: 1_500,
  };
  let outbox = enqueueProgressMutation([], session, NOW);
  outbox = enqueueProgressMutation(
    outbox,
    { ...session, taskTitle: 'Latest' },
    NOW + 1,
  );
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].body.taskTitle, 'Latest');

  outbox = markProgressMutationAttempt(outbox, outbox[0].id);
  assert.equal(outbox[0].attempts, 1);
  assert.deepEqual(removeProgressMutation(outbox, outbox[0].id), []);
  assert.deepEqual(normalizeProgressOutbox([{ nope: true }], NOW), []);
});

function queuedSession(index: number, completedAt = NOW - index * 60_000) {
  const completed = new Date(completedAt);
  return {
    kind: 'session',
    sessionId: `session:offline-${index}`,
    dateKey: completed.toISOString().slice(0, 10),
    completedAt: completed.toISOString(),
    durationSeconds: 1_500,
    biome: index % 2 === 0 ? 'meadow' : 'coastal',
    mode: 'focus',
    worldState: { stale: true },
  };
}

void test('long-lived offline sessions are retained and stripped of stale world snapshots', () => {
  const scope = persistenceScopeForUser('offline-account');
  const oldCompletion = NOW - 100 * 86_400_000;
  const outbox = enqueueProgressMutation(
    [],
    queuedSession(1, oldCompletion),
    NOW,
    scope,
    'offline-browser',
  );
  assert.equal(outbox.length, 1);
  assert.equal(
    outbox[0].body.completedAt,
    new Date(oldCompletion).toISOString(),
  );
  assert.equal('worldState' in outbox[0].body, false);
  assert.equal(
    normalizeProgressOutbox(outbox, NOW + 365 * 86_400_000, scope).length,
    1,
  );
});

void test('overflow compaction is cumulative across successful sync cycles', () => {
  const scope = persistenceScopeForUser('large-offline-account');
  let outbox = normalizeProgressOutbox([], NOW, scope, 'durable-browser');
  for (let index = 0; index < 100; index += 1) {
    outbox = enqueueProgressMutation(
      outbox,
      queuedSession(index),
      NOW + index,
      scope,
      'durable-browser',
    );
  }
  assert.equal(outbox.filter(({ body }) => body.kind === 'session').length, 96);
  let rollup = outbox.find(({ body }) => body.compactedOutbox === true);
  assert.ok(rollup);
  assert.equal(
    (rollup.body.state as { profile: { totalSessions: number } }).profile
      .totalSessions,
    4,
  );
  outbox = markProgressMutationSynced(outbox, rollup.id).filter(
    ({ body }) => body.kind !== 'session',
  );
  assert.equal(isProgressMutationPending(outbox[0]), false);
  for (let index = 100; index < 200; index += 1) {
    outbox = enqueueProgressMutation(
      outbox,
      queuedSession(index),
      NOW + index,
      scope,
      'durable-browser',
    );
  }
  rollup = outbox.find(({ body }) => body.compactedOutbox === true);
  assert.ok(rollup);
  assert.equal(
    (rollup.body.state as { profile: { totalSessions: number } }).profile
      .totalSessions,
    8,
  );
  assert.equal(isProgressMutationPending(rollup), true);
  assert.ok(outbox.length <= 97);
});

void test('uncertain session deliveries remain exact-ID retries instead of aggregate data', () => {
  const scope = persistenceScopeForUser('uncertain-account');
  let outbox = enqueueProgressMutation(
    [],
    queuedSession(0),
    NOW,
    scope,
    'uncertain-browser',
  );
  outbox = markProgressMutationAttempt(outbox, 'session:session:offline-0');
  for (let index = 1; index < 110; index += 1) {
    outbox = enqueueProgressMutation(
      outbox,
      queuedSession(index),
      NOW + index,
      scope,
      'uncertain-browser',
    );
  }
  const uncertain = outbox.find(
    ({ body }) => body.sessionId === 'session:offline-0',
  );
  assert.equal(uncertain?.attempts, 1);
  assert.ok(outbox.some(({ body }) => body.compactedOutbox === true));
});

void test('guest import revisions advance with append-only guest progress', () => {
  const first = guestImportRevision({
    profile: {
      xp: 350,
      totalSessions: 1,
      totalMinutes: 25,
      totalDetails: 24,
      secretsFound: [],
    },
  });
  const next = guestImportRevision({
    profile: {
      xp: 365,
      totalSessions: 1,
      totalMinutes: 25,
      totalDetails: 24,
      secretsFound: ['windmill'],
    },
  });
  assert.ok(next > first);
});

function worldWithTimber(timber: number) {
  const world = createDefaultWorldSystemState();
  world.livingTown.resources.timber = timber;
  return world;
}

void test('world rebasing accounts for concurrent earnings and local spending', () => {
  const blueprint = ALL_TOWN_BLUEPRINTS[0];
  const base = worldWithTimber(100);
  const desired = structuredClone(base);
  desired.livingTown.resources.timber = 20;
  desired.livingTown.blueprints = [
    {
      id: blueprint.id,
      piecesBuilt: 0,
      startedAt: '2026-08-29T12:00:00.000Z',
    },
  ];
  const remote = worldWithTimber(150);
  const rebased = rebaseWorldSystemState(base, desired, remote);
  assert.equal(rebased.livingTown.resources.timber, 70);
  assert.equal(rebased.livingTown.blueprints[0]?.id, blueprint.id);
});

void test('world mutation retries are idempotent and evolving mutations apply only their new delta', () => {
  const base = worldWithTimber(100);
  const desired = worldWithTimber(20);
  const first = resolveWorldMutationState({
    baseState: base,
    desiredState: desired,
    remoteState: worldWithTimber(150),
    baseRevision: 4,
    remoteRevision: 5,
  });
  assert.equal(first.state.livingTown.resources.timber, 70);
  const lostResponseRetry = resolveWorldMutationState({
    baseState: base,
    desiredState: desired,
    remoteState: first.state,
    baseRevision: 4,
    remoteRevision: 6,
    appliedDesiredState: desired,
  });
  assert.equal(lostResponseRetry.idempotent, true);
  assert.equal(lostResponseRetry.state.livingTown.resources.timber, 70);

  const newerDesired = worldWithTimber(10);
  const remoteAfterAnotherGain = worldWithTimber(100);
  const evolved = resolveWorldMutationState({
    baseState: first.state,
    desiredState: newerDesired,
    remoteState: remoteAfterAnotherGain,
    baseRevision: 6,
    remoteRevision: 7,
    appliedDesiredState: desired,
  });
  assert.equal(evolved.idempotent, false);
  assert.equal(evolved.state.livingTown.resources.timber, 90);
});

void test('duplicate semantic purchases conflict and duplicate stage progress does not advance twice', () => {
  const blueprint = ALL_TOWN_BLUEPRINTS[0];
  const base = worldWithTimber(100);
  const desired = structuredClone(base);
  desired.livingTown.resources.timber = 20;
  desired.livingTown.blueprints = [
    {
      id: blueprint.id,
      piecesBuilt: 0,
      startedAt: '2026-08-29T12:00:00.000Z',
    },
  ];
  const remote = structuredClone(desired);
  assert.throws(
    () => rebaseWorldSystemState(base, desired, remote),
    WorldRebaseConflictError,
  );
  const independentlySpentRemote = worldWithTimber(20);
  assert.throws(
    () => rebaseWorldSystemState(base, desired, independentlySpentRemote),
    WorldRebaseConflictError,
  );

  const stageDesired = structuredClone(base);
  const stageRemote = structuredClone(base);
  stageDesired.livingTown.settlements[0].stage = 1;
  stageRemote.livingTown.settlements[0].stage = 1;
  assert.equal(
    rebaseWorldSystemState(base, stageDesired, stageRemote).livingTown
      .settlements[0].stage,
    1,
  );
});

void test('guest world import adds gains without replacing account settings or removals', () => {
  const previousGuest = createDefaultWorldSystemState();
  const nextGuest = structuredClone(previousGuest);
  nextGuest.season = 'summer';
  nextGuest.cofocusEnabled = true;
  nextGuest.weatherMemory.rain = 99;
  nextGuest.livingTown.resources.timber += 10;
  nextGuest.decorations = [
    {
      id: 'guest-lantern',
      biome: 'meadow',
      kind: 'lantern',
      slot: 1,
      placedAt: '2026-08-29T12:00:00.000Z',
    },
  ];
  const account = worldWithTimber(100);
  account.season = 'winter';
  account.cofocusEnabled = false;
  account.weatherMemory.rain = 0.7;
  const imported = mergeGuestWorldImport(previousGuest, nextGuest, account);
  assert.equal(imported.season, 'winter');
  assert.equal(imported.cofocusEnabled, false);
  assert.equal(imported.weatherMemory.rain, 0.7);
  assert.equal(imported.livingTown.resources.timber, 110);
  assert.equal(imported.decorations[0]?.id, 'guest-lantern');

  const accountAfterRemoval = structuredClone(imported);
  accountAfterRemoval.decorations = [];
  const retried = mergeGuestWorldImport(
    nextGuest,
    nextGuest,
    accountAfterRemoval,
  );
  assert.equal(retried.livingTown.resources.timber, 110);
  assert.deepEqual(retried.decorations, []);
});

void test('restored pending settings retain sessions reconstructed during world load', () => {
  const recovered = worldWithTimber(130);
  recovered.livingTown.recentSessionIds = ['session:recovered-on-get'];
  recovered.livingTown.chronicle = [
    {
      id: 'session-session:recovered-on-get',
      at: '2026-08-29T12:00:00.000Z',
      biome: 'meadow',
      kind: 'session',
      title: 'Recovered chapter',
      detail: 'Recovered from the immutable focus session.',
    },
  ];
  const pending = worldWithTimber(80);
  pending.season = 'autumn';
  const merged = mergeRecoveredWorldWithPending(recovered, pending);
  assert.equal(merged.season, 'autumn');
  assert.equal(merged.livingTown.resources.timber, 130);
  assert.deepEqual(merged.livingTown.recentSessionIds, [
    'session:recovered-on-get',
  ]);
  assert.equal(merged.livingTown.chronicle[0]?.title, 'Recovered chapter');
});

void test('pending world mutations round-trip only within their owner scope', () => {
  const firstScope = persistenceScopeForUser('world-owner-a');
  const secondScope = persistenceScopeForUser('world-owner-b');
  const base = worldWithTimber(100);
  const desired = worldWithTimber(80);
  const pending = createPendingWorldMutation({
    accountScope: firstScope,
    baseRevision: 12,
    baseState: base,
    desiredState: desired,
    mutationId: 'world:durable-mutation',
    now: NOW,
  });
  assert.equal(normalizePendingWorldMutation(pending, secondScope), null);
  const restored = normalizePendingWorldMutation(pending, firstScope);
  assert.equal(restored?.baseRevision, 12);
  assert.equal(restored?.desiredState.livingTown.resources.timber, 80);
  assert.equal(markWorldMutationAttempt(restored!).attempts, 1);
});
