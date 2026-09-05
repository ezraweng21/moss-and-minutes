import assert from 'node:assert/strict';
import test from 'node:test';

import {
  completionMetadata,
  currentStreakDays,
  normalizeSessionId,
  parseCompletionDateKey,
  parseHistoricalCompletion,
  parseRecentDateKey,
} from '../lib/progress-integrity';

const NOW = new Date('2026-08-29T12:00:00.000Z');

void test('session identifiers are stable, bounded, and control-character free', () => {
  assert.equal(normalizeSessionId('  abc-123_test:9  '), 'abc-123_test:9');
  assert.equal(normalizeSessionId('has spaces'), '');
  assert.equal(normalizeSessionId('\nunsafe'), '');
  assert.equal(normalizeSessionId(`a${'b'.repeat(80)}`), '');
  assert.equal(normalizeSessionId(null), '');
});

void test('durable completion metadata accepts long offline retries without accepting forged dates', () => {
  const delayed = new Date(NOW.getTime() - 46 * 86_400_000);
  const multiYear = new Date(NOW.getTime() - 3 * 365 * 86_400_000);
  assert.equal(
    parseHistoricalCompletion(delayed.toISOString(), NOW),
    delayed.toISOString(),
  );
  assert.equal(
    parseHistoricalCompletion(multiYear.toISOString(), NOW),
    multiYear.toISOString(),
  );
  assert.equal(
    parseHistoricalCompletion(
      new Date(NOW.getTime() - 10 * 365 * 86_400_000 - 1).toISOString(),
      NOW,
    ),
    '',
  );
  assert.equal(
    parseHistoricalCompletion(
      new Date(NOW.getTime() + 5 * 60_000 + 1).toISOString(),
      NOW,
    ),
    '',
  );
});

void test('completion date keys follow the captured timestamp and legacy queues recover deterministically', () => {
  const completedAt = '2026-06-15T00:30:00.000Z';
  assert.equal(parseCompletionDateKey('2026-06-15', completedAt), '2026-06-15');
  assert.equal(parseCompletionDateKey('2026-06-14', completedAt), '2026-06-14');
  assert.equal(parseCompletionDateKey('2026-06-16', completedAt), '2026-06-16');
  assert.equal(parseCompletionDateKey('2026-06-13', completedAt), '');
  assert.deepEqual(completionMetadata('2026-06-15', completedAt, NOW), {
    dateKey: '2026-06-15',
    completedAt,
  });
  assert.deepEqual(completionMetadata('2026-06-15', undefined, NOW), {
    dateKey: '2026-06-15',
    completedAt: '2026-06-15T12:00:00.000Z',
  });
});

void test('focus dates are real calendar dates close to completion time', () => {
  assert.equal(parseRecentDateKey('2026-08-29', NOW), '2026-08-29');
  assert.equal(parseRecentDateKey('2026-08-28', NOW), '2026-08-28');
  assert.equal(parseRecentDateKey('2026-08-30', NOW), '2026-08-30');
  assert.equal(parseRecentDateKey('2026-02-30', NOW), '');
  assert.equal(parseRecentDateKey('2025-08-29', NOW), '');
  assert.equal(parseRecentDateKey('not-a-date', NOW), '');
});

void test('current streak expires after a missed day without changing history', () => {
  assert.equal(currentStreakDays('2026-08-29', 7, NOW), 7);
  assert.equal(currentStreakDays('2026-08-28', 7, NOW), 7);
  assert.equal(currentStreakDays('2026-08-27', 7, NOW), 0);
  assert.equal(currentStreakDays('invalid', 7, NOW), 0);
  assert.equal(currentStreakDays('2026-08-29', -4, NOW), 0);
});
