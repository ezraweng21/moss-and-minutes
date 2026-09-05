import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildFocusChart,
  filterFocusHistory,
  focusHistoryCsv,
  normalizeFocusGoals,
  summarizeFocusRange,
  type FocusHistorySession,
} from '../components/progress-insights';

const sessions: FocusHistorySession[] = [
  {
    id: 'session-one',
    biome: 'meadow',
    task_title: 'Draft the opening',
    town_summary: 'Pip planted an orchard.',
    date_key: '2026-09-05',
    focus_minutes: 25,
    xp_earned: 350,
    completed_at: '2026-09-05T18:00:00.000Z',
  },
  {
    id: 'session-two',
    biome: 'volcanic',
    task_title: 'Study geology',
    town_summary: 'The forge gained a chimney.',
    date_key: '2026-09-04',
    focus_minutes: 45,
    xp_earned: 570,
    completed_at: '2026-09-04T18:00:00.000Z',
  },
];

void test('focus summaries compare equal periods and preserve zero days', () => {
  const summary = summarizeFocusRange(
    [
      { date_key: '2026-08-29', sessions: 1, minutes: 25 },
      { date_key: '2026-09-04', sessions: 2, minutes: 50 },
      { date_key: '2026-09-05', sessions: 1, minutes: 25 },
    ],
    7,
    '2026-09-05',
  );

  assert.equal(summary.minutes, 75);
  assert.equal(summary.sessions, 3);
  assert.equal(summary.activeDays, 2);
  assert.equal(summary.averageMinutesPerSession, 25);
  assert.equal(summary.previousMinutes, 25);
  assert.equal(summary.trendPercent, 200);
  assert.equal(summary.bestDay?.date_key, '2026-09-04');
});

void test('focus summaries treat activity after a zero period as a new baseline', () => {
  const summary = summarizeFocusRange(
    [{ date_key: '2026-09-05', sessions: 1, minutes: 25 }],
    7,
    '2026-09-05',
  );

  assert.equal(summary.previousMinutes, 0);
  assert.equal(summary.minutes, 25);
  assert.equal(summary.trendPercent, null);
});

void test('focus chart returns stable bucket counts for every range', () => {
  assert.equal(buildFocusChart([], 7, '2026-09-05').length, 7);
  assert.equal(buildFocusChart([], 30, '2026-09-05').length, 15);
  assert.equal(buildFocusChart([], 365, '2026-09-05').length, 12);
});

void test('history filtering searches intentions, town results, and biomes', () => {
  assert.deepEqual(
    filterFocusHistory(sessions, { biome: 'volcanic', query: '' }).map(
      ({ id }) => id,
    ),
    ['session-two'],
  );
  assert.deepEqual(
    filterFocusHistory(sessions, { biome: 'all', query: 'orchard' }).map(
      ({ id }) => id,
    ),
    ['session-one'],
  );
  assert.deepEqual(
    filterFocusHistory(sessions, { biome: 'all', query: 'cinderheart' }).map(
      ({ id }) => id,
    ),
    ['session-two'],
  );
});

void test('CSV export escapes formulas and quotes', () => {
  const csv = focusHistoryCsv([
    {
      ...sessions[0],
      task_title: '=IMPORTXML("unsafe")',
    },
  ]);

  assert.match(csv, /"'=IMPORTXML\(""unsafe""\)"/);
  assert.equal(csv.split('\n').length, 2);
});

void test('goal settings are clamped to humane timer bounds', () => {
  assert.deepEqual(normalizeFocusGoals(null), {
    dailyMinutes: 25,
    weeklyMinutes: 100,
  });
  assert.deepEqual(
    normalizeFocusGoals({ dailyMinutes: 0, weeklyMinutes: 99999 }),
    { dailyMinutes: 5, weeklyMinutes: 2520 },
  );
});
