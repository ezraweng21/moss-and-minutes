import assert from 'node:assert/strict';
import test from 'node:test';

import {
  currentStreakDays,
  normalizeSessionId,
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
