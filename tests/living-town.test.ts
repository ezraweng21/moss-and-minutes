import assert from 'node:assert/strict';
import test from 'node:test';

import {
  acceptTownCommission,
  advanceLivingTownAfterSession,
  claimTownCommission,
  claimTownQuest,
  CONTINENTAL_WORKS,
  createDefaultLivingTownState,
  getCurrentTownEvent,
  getLivingTownVisualState,
  getTownBlueprintState,
  getTownCommissionState,
  getTownExpeditionState,
  getTownQuestState,
  normalizeLivingTownState,
  startContinentalWork,
  startTownBlueprint,
  startTownExpedition,
  talkToResident,
  TOWN_BLUEPRINTS,
  TOWN_COMMISSIONS,
  TOWN_EXPEDITIONS,
  TOWN_HOTSPOTS,
  visitTownHotspot,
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

void test('every biome offers three authored 8-12 piece neighborhood branches', () => {
  for (const biome of BIOME_ATLAS) {
    const options = TOWN_BLUEPRINTS[biome.id];
    assert.equal(options.length, 3);
    assert.equal(new Set(options.map((option) => option.id)).size, 3);
    assert.equal(
      options.every(
        (option) => option.pieces.length >= 8 && option.pieces.length <= 12,
      ),
      true,
    );
  }
});

void test('a neighborhood deducts materials once and Pip places one piece per session', () => {
  const initial = normalizeLivingTownState({
    ...createDefaultLivingTownState(),
    resources: {
      timber: 100,
      stone: 100,
      provisions: 100,
      lore: 100,
      glow: 100,
    },
    settlements: [
      { biome: 'meadow', stage: 1, progress: 0, sessions: 1, minutes: 25 },
    ],
  });
  const definition = TOWN_BLUEPRINTS.meadow[0];
  const started = startTownBlueprint(
    initial,
    definition.id,
    '2026-09-01T12:00:00.000Z',
  );
  const duplicateStart = startTownBlueprint(
    started.state,
    TOWN_BLUEPRINTS.meadow[1].id,
    '2026-09-01T12:01:00.000Z',
  );

  assert.equal(started.changed, true);
  assert.equal(started.state.resources.timber, 82);
  assert.equal(started.state.resources.provisions, 88);
  assert.equal(duplicateStart.changed, false);
  assert.deepEqual(duplicateStart.state.resources, started.state.resources);

  const first = advanceLivingTownAfterSession(started.state, {
    biome: 'meadow',
    minutes: 25,
    sessionId: 'blueprint-one',
    completedAt: '2026-09-02T12:00:00.000Z',
  });
  const replay = advanceLivingTownAfterSession(first.state, {
    biome: 'meadow',
    minutes: 25,
    sessionId: 'blueprint-one',
    completedAt: '2026-09-02T12:00:00.000Z',
  });
  assert.equal(getTownBlueprintState(first.state, 'meadow')?.piecesBuilt, 1);
  assert.deepEqual(first.placedExpansionPieces, [definition.pieces[0]]);
  assert.equal(replay.duplicate, true);
  assert.equal(getTownBlueprintState(replay.state, 'meadow')?.piecesBuilt, 1);

  let state = first.state;
  for (let index = 1; index < definition.pieces.length; index += 1) {
    state = advanceLivingTownAfterSession(state, {
      biome: 'meadow',
      minutes: 25,
      sessionId: `blueprint-${index + 1}`,
      completedAt: `2026-09-${String(index + 2).padStart(2, '0')}T12:00:00.000Z`,
    }).state;
  }
  assert.equal(
    getTownBlueprintState(state, 'meadow')?.piecesBuilt,
    definition.pieces.length,
  );
  assert.equal(state.unlocks.includes(definition.reward.id), true);
});

void test('Continental Works require progression, spend stores, and advance at endpoints', () => {
  const blueprint = TOWN_BLUEPRINTS.meadow[0];
  const work = CONTINENTAL_WORKS[0];
  const initial = normalizeLivingTownState({
    ...createDefaultLivingTownState(),
    resources: {
      timber: 100,
      stone: 100,
      provisions: 100,
      lore: 100,
      glow: 100,
    },
    blueprints: [
      {
        id: blueprint.id,
        piecesBuilt: blueprint.pieces.length,
        startedAt: '2026-08-01T12:00:00.000Z',
        completedAt: '2026-08-10T12:00:00.000Z',
      },
    ],
  });
  const started = startContinentalWork(
    initial,
    work.id,
    '2026-09-01T12:00:00.000Z',
  );
  assert.equal(started.changed, true);
  assert.equal(started.state.resources.timber, 72);
  assert.equal(started.state.resources.stone, 82);

  const wrongBiome = advanceLivingTownAfterSession(started.state, {
    biome: 'desert',
    minutes: 25,
    sessionId: 'works-wrong-biome',
  });
  assert.equal(wrongBiome.state.continentalWorks[0].piecesBuilt, 0);
  const endpoint = advanceLivingTownAfterSession(wrongBiome.state, {
    biome: 'autumn',
    minutes: 25,
    sessionId: 'works-endpoint',
  });
  assert.equal(endpoint.state.continentalWorks[0].piecesBuilt, 1);
  assert.equal(endpoint.placedExpansionPieces.includes(work.pieces[0]), true);
});

void test('resident commissions award persistent items and resources only once', () => {
  const definition = TOWN_COMMISSIONS.find(
    (commission) => commission.biome === 'meadow',
  );
  assert.ok(definition);
  const initial = normalizeLivingTownState({
    ...createDefaultLivingTownState(),
    settlements: [
      { biome: 'meadow', stage: 1, progress: 0, sessions: 1, minutes: 25 },
    ],
  });
  const accepted = acceptTownCommission(
    initial,
    definition.id,
    '2026-09-01T12:00:00.000Z',
  );
  assert.equal(accepted.changed, true);
  let state = accepted.state;
  for (let index = 0; index < definition.target; index += 1) {
    state = advanceLivingTownAfterSession(state, {
      biome: 'meadow',
      minutes: 5,
      sessionId: `commission-session-${index}`,
    }).state;
  }
  assert.equal(
    getTownCommissionState(state, definition.id)?.progress,
    definition.target,
  );
  const claimed = claimTownCommission(
    state,
    definition.id,
    '2026-09-05T12:00:00.000Z',
  );
  const replay = claimTownCommission(
    claimed.state,
    definition.id,
    '2026-09-05T12:01:00.000Z',
  );
  assert.equal(claimed.changed, true);
  assert.equal(claimed.state.unlocks.includes(definition.unlock.id), true);
  assert.equal(replay.changed, false);
  assert.deepEqual(replay.state.resources, claimed.state.resources);
});

void test('expedition fragments reveal one per session and persist a micro-landmark', () => {
  const definition = TOWN_EXPEDITIONS.find(
    (expedition) => expedition.biome === 'marsh',
  );
  assert.ok(definition);
  const initial = normalizeLivingTownState({
    ...createDefaultLivingTownState(),
    resources: { provisions: 20 },
    settlements: [
      { biome: 'marsh', stage: 1, progress: 0, sessions: 1, minutes: 25 },
    ],
  });
  const started = startTownExpedition(
    initial,
    definition.id,
    '2026-09-01T12:00:00.000Z',
  );
  assert.equal(started.changed, true);
  assert.equal(started.state.resources.provisions, 20 - definition.supplyCost);
  let state = started.state;
  for (let index = 0; index < definition.steps.length; index += 1) {
    state = advanceLivingTownAfterSession(state, {
      biome: 'marsh',
      minutes: 25,
      sessionId: `expedition-fragment-${index}`,
    }).state;
  }
  assert.equal(
    getTownExpeditionState(state, 'marsh')?.stepsCompleted,
    definition.steps.length,
  );
  assert.equal(state.unlocks.includes(definition.reward.id), true);
  assert.equal(
    getLivingTownVisualState(state).landmarkIds.includes(definition.reward.id),
    true,
  );
});

void test('hotspot first-visit supplies cannot be farmed', () => {
  const hotspot = TOWN_HOTSPOTS.find(
    (definition) => definition.biome === 'meadow',
  );
  assert.ok(hotspot?.firstReward);
  const initial = normalizeLivingTownState({
    ...createDefaultLivingTownState(),
    settlements: [
      {
        biome: 'meadow',
        stage: hotspot.unlockStage,
        progress: 0,
        sessions: 2,
        minutes: 50,
      },
    ],
  });
  const first = visitTownHotspot(
    initial,
    hotspot.id,
    '2026-09-01T12:00:00.000Z',
  );
  const repeat = visitTownHotspot(
    first.state,
    hotspot.id,
    '2026-09-01T12:01:00.000Z',
  );
  assert.equal(first.changed, true);
  assert.equal(repeat.changed, true);
  assert.equal(repeat.rewards.length, 0);
  assert.deepEqual(repeat.state.resources, first.state.resources);
  assert.equal(repeat.state.hotspots[0].visits, 2);
});
