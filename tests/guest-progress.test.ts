import assert from 'node:assert/strict';
import test from 'node:test';

import {
  advanceGuestProgressAfterSession,
  createDefaultGuestProgressState,
  normalizeGuestProgressState,
  recordGuestSecret,
} from '../components/guest-progress';

void test('guest sessions update the yearbook, biome, recent memory, and XP once', () => {
  const first = advanceGuestProgressAfterSession(
    createDefaultGuestProgressState(),
    {
      sessionId: 'guest-session-one',
      biome: 'coastal',
      dateKey: '2026-08-29',
      durationSeconds: 25 * 60,
      detailsBuilt: 24,
      completedAt: '2026-08-29T12:00:00.000Z',
      taskTitle: '<Draft>\u202e the lighthouse chapter',
      townSummary: 'The harbor gained a new lantern rail.',
    },
  );
  const replay = advanceGuestProgressAfterSession(first.state, {
    sessionId: 'guest-session-one',
    biome: 'coastal',
    dateKey: '2026-08-29',
    durationSeconds: 25 * 60,
  });

  assert.equal(first.duplicate, false);
  assert.equal(first.xpEarned, 350);
  assert.equal(first.state.profile.totalSessions, 1);
  assert.equal(first.state.profile.totalMinutes, 25);
  assert.equal(first.state.biomes.coastal.details, 24);
  assert.equal(first.state.activity[0].minutes, 25);
  assert.equal(
    first.state.recent[0].task_title,
    'Draft the lighthouse chapter',
  );
  assert.equal(replay.duplicate, true);
  assert.deepEqual(replay.state, first.state);
});

void test('legacy guest biome saves migrate without losing totals', () => {
  const state = normalizeGuestProgressState(null, {
    meadow: { sessions: 2, minutes: 50, details: 48 },
    volcanic: { sessions: 1, minutes: 15, details: 24 },
  });

  assert.equal(state.profile.totalSessions, 3);
  assert.equal(state.profile.totalMinutes, 65);
  assert.equal(state.profile.totalDetails, 72);
  assert.equal(state.profile.xp, 930);
  assert.equal(state.biomes.volcanic.sessions, 1);
});

void test('guest discoveries grant XP once and survive normalization', () => {
  const first = recordGuestSecret(
    createDefaultGuestProgressState(),
    'frog_inspector',
  );
  const replay = recordGuestSecret(first.state, 'frog_inspector');
  const restored = normalizeGuestProgressState(
    JSON.parse(JSON.stringify(first.state)),
  );

  assert.equal(first.awarded, true);
  assert.equal(first.xpEarned, 15);
  assert.equal(replay.awarded, false);
  assert.equal(replay.xpEarned, 0);
  assert.deepEqual(restored.profile.secretsFound, ['frog_inspector']);
  assert.equal(restored.profile.xp, 15);
});

void test('guest normalization bounds malformed and long-running browser state', () => {
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  let state = normalizeGuestProgressState({
    profile: {
      xp: Number.POSITIVE_INFINITY,
      secretsFound: ['valid-secret', 'valid-secret', '<unsafe>'],
    },
    activity: [
      { date_key: 'not-a-day', sessions: 999, minutes: 999 },
      { date_key: '2000-01-01', sessions: 1, minutes: 25 },
    ],
    biomes: {
      meadow: { sessions: -10, minutes: 'bad', details: 50 },
    },
  });
  for (let index = 0; index < 80; index += 1) {
    state = advanceGuestProgressAfterSession(state, {
      sessionId: `bounded-guest-${index}`,
      biome: 'meadow',
      dateKey,
      durationSeconds: 60,
      completedAt: new Date(Date.now() + index * 60_000).toISOString(),
    }).state;
  }

  assert.equal(state.recent.length, 60);
  assert.equal(state.recentSessionIds.length, 80);
  assert.equal(state.profile.streakDays, 1);
  assert.equal(state.profile.secretsFound.includes('<unsafe>'), false);
  assert.ok(Buffer.byteLength(JSON.stringify(state), 'utf8') < 64 * 1024);
});

void test('independent guest browser snapshots merge without mutating totals', async () => {
  const { mergeGuestProgressStates } =
    await import('../components/guest-progress');
  const coastal = advanceGuestProgressAfterSession(
    createDefaultGuestProgressState(),
    {
      sessionId: 'coastal-browser-session',
      biome: 'coastal',
      dateKey: '2026-08-28',
      durationSeconds: 25 * 60,
    },
  ).state;
  const alpine = advanceGuestProgressAfterSession(
    createDefaultGuestProgressState(),
    {
      sessionId: 'alpine-browser-session',
      biome: 'alpine',
      dateKey: '2026-08-29',
      durationSeconds: 15 * 60,
    },
  ).state;
  const merged = mergeGuestProgressStates([coastal, alpine]);

  assert.equal(merged.profile.totalSessions, 2);
  assert.equal(merged.profile.totalMinutes, 40);
  assert.equal(merged.biomes.coastal.sessions, 1);
  assert.equal(merged.biomes.alpine.sessions, 1);
  assert.deepEqual(merged.recent.map(({ id }) => id).sort(), [
    'alpine-browser-session',
    'coastal-browser-session',
  ]);
});
