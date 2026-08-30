import assert from 'node:assert/strict';
import test from 'node:test';

import {
  advanceLivingTownAfterSession,
  claimTownQuest,
  createDefaultLivingTownState,
  getCurrentTownEvent,
  getTownQuestState,
  normalizeLivingTownState,
  talkToResident,
} from '../components/living-town';
import {
  createDefaultWorldSystemState,
  normalizeWorldSystemState,
  weatherAfterSession,
} from '../components/world-systems';
import { BIOME_ATLAS } from '../components/world-config';

void test('a session advances once and remains idempotent on replay', () => {
  const initial = createDefaultLivingTownState();
  const first = advanceLivingTownAfterSession(initial, {
    biome: 'meadow',
    minutes: 25,
    sessionId: 'session-one',
    completedAt: '2026-08-29T12:00:00.000Z',
    taskTitle: '<Finish>\u202e the draft',
  });
  const replay = advanceLivingTownAfterSession(first.state, {
    biome: 'meadow',
    minutes: 25,
    sessionId: 'session-one',
    completedAt: '2026-08-29T12:00:00.000Z',
  });

  assert.equal(first.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.deepEqual(replay.state, first.state);
  assert.equal(first.state.settlements[0].sessions, 1);
  assert.equal(first.chronicleEntry?.title.includes('<'), false);
  assert.equal(first.chronicleEntry?.title.includes('\u202e'), false);
});

void test('session history and chronicles stay bounded after long play', () => {
  let state = createDefaultLivingTownState();
  for (let index = 0; index < 90; index += 1) {
    state = advanceLivingTownAfterSession(state, {
      biome: 'meadow',
      minutes: 25,
      sessionId: `bounded-${index}`,
      completedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    }).state;
  }

  assert.equal(state.recentSessionIds.length, 64);
  assert.equal(state.chronicle.length, 48);
  assert.equal(state.recentSessionIds[0], 'bounded-26');
  assert.ok(Buffer.byteLength(JSON.stringify(state), 'utf8') < 64 * 1024);
});

void test('quest rewards can only be claimed once', () => {
  let state = createDefaultLivingTownState();
  for (let index = 0; index < 3; index += 1) {
    state = advanceLivingTownAfterSession(state, {
      biome: 'meadow',
      minutes: 5,
      sessionId: `quest-session-${index}`,
      completedAt: `2026-08-2${index + 1}T12:00:00.000Z`,
    }).state;
  }
  assert.equal(getTownQuestState(state, 'meadow-hedge-by-hedge').progress, 3);

  const firstClaim = claimTownQuest(
    state,
    'meadow-hedge-by-hedge',
    '2026-08-29T12:00:00.000Z',
  );
  const secondClaim = claimTownQuest(
    firstClaim.state,
    'meadow-hedge-by-hedge',
    '2026-08-29T12:01:00.000Z',
  );
  assert.equal(firstClaim.claimed, true);
  assert.equal(secondClaim.claimed, false);
  assert.deepEqual(secondClaim.state.resources, firstClaim.state.resources);
});

void test('resident daily XP resists same-day repeats and clock rollback', () => {
  const unlocked = advanceLivingTownAfterSession(
    createDefaultLivingTownState(),
    {
      biome: 'meadow',
      minutes: 25,
      sessionId: 'resident-unlock',
    },
  ).state;
  const first = talkToResident(
    unlocked,
    'meadow-mara',
    '2026-08-29T12:00:00.000Z',
  );
  const repeat = talkToResident(
    first.state,
    'meadow-mara',
    '2026-08-29T23:00:00.000Z',
  );
  const rollback = talkToResident(
    first.state,
    'meadow-mara',
    '2026-08-28T12:00:00.000Z',
  );

  assert.equal(first.talked, true);
  assert.equal(repeat.talked, false);
  assert.equal(rollback.talked, false);
  assert.equal(repeat.bond.xp, first.bond.xp);
  assert.equal(rollback.bond.xp, first.bond.xp);
});

void test('world normalization rejects malformed decorations and enforces caps', () => {
  const validDecorations = BIOME_ATLAS.flatMap((biome) =>
    Array.from({ length: 12 }, (_, slot) => ({
      biome: biome.id,
      id: `${biome.id}-decoration-${slot}`,
      kind: 'lantern' as const,
      placedAt: '2026-08-29T12:00:00Z',
      slot,
    })),
  );
  const normalized = normalizeWorldSystemState({
    ...createDefaultWorldSystemState(),
    decorations: [
      {
        biome: 'meadow',
        id: '<unsafe>',
        kind: 'lantern',
        placedAt: 'not-a-date',
        slot: 0,
      },
      ...validDecorations,
      ...validDecorations,
    ],
    wildlifeSeen: ['meadow-fox', 'meadow-fox', 'not-real'],
  });

  assert.equal(normalized.decorations.length, 120);
  assert.equal(normalized.wildlifeSeen.length, 1);
  assert.equal(
    normalized.decorations.every(
      (decoration) => decoration.placedAt === '2026-08-29T12:00:00.000Z',
    ),
    true,
  );
  assert.ok(Buffer.byteLength(JSON.stringify(normalized), 'utf8') < 64 * 1024);
});

void test('normalizers and generated weather keep every meter in range', () => {
  const state = normalizeLivingTownState({
    resources: { timber: Number.POSITIVE_INFINITY, stone: -50 },
    ecology: [{ biome: 'meadow', flora: 500, fauna: -20, harmony: 'bad' }],
  });
  const weather = weatherAfterSession(
    { heat: 99, rain: -20, snow: Number.NaN },
    'rain',
    'winter',
  );

  assert.equal(state.resources.timber, 0);
  assert.equal(state.resources.stone, 0);
  assert.deepEqual(state.ecology[0], {
    biome: 'meadow',
    flora: 100,
    fauna: 0,
    harmony: 0,
  });
  assert.equal(
    Object.values(weather).every((meter) => meter >= 0 && meter <= 1),
    true,
  );
});

void test('town events are deterministic for the same instant', () => {
  const state = createDefaultLivingTownState();
  const first = getCurrentTownEvent(state, '2026-08-29T12:00:00.000Z');
  const second = getCurrentTownEvent(state, '2026-08-29T12:00:00.000Z');
  assert.deepEqual(second, first);
  assert.ok(new Date(first.endsAt) > new Date(first.startsAt));
});
