import assert from 'node:assert/strict';
import test from 'node:test';

import {
  normalizeWorldQualityMode,
  resolveWorldPerformanceProfile,
} from '../components/world-performance';

void test('normalizes unknown saved quality preferences to auto', () => {
  assert.equal(normalizeWorldQualityMode('high'), 'high');
  assert.equal(normalizeWorldQualityMode('battery'), 'battery');
  assert.equal(normalizeWorldQualityMode('something-else'), 'auto');
  assert.equal(normalizeWorldQualityMode(null), 'auto');
});

void test('high quality retains more detail than battery saver', () => {
  const environment = {
    mobile: false,
    pixelRatio: 2,
    reducedMotion: false,
    hardwareConcurrency: 8,
    deviceMemory: 8,
  };
  const high = resolveWorldPerformanceProfile('high', environment);
  const saver = resolveWorldPerformanceProfile('battery', environment);

  assert.ok(high.maxDpr > saver.maxDpr);
  assert.ok(high.targetFps > saver.targetFps);
  assert.ok(high.ecologyScale > saver.ecologyScale);
  assert.ok(high.terrainSegments > saver.terrainSegments);
  assert.equal(high.labels, true);
  assert.equal(saver.labels, false);
});

void test('auto uses the battery profile for constrained devices', () => {
  const profile = resolveWorldPerformanceProfile('auto', {
    mobile: true,
    pixelRatio: 3,
    reducedMotion: false,
    hardwareConcurrency: 4,
    deviceMemory: 4,
    saveData: true,
  });

  assert.equal(profile.resolved, 'battery');
  assert.equal(profile.labels, false);
  assert.ok(profile.particleScale < 0.5);
});

void test('auto keeps a balanced profile on a capable desktop', () => {
  const profile = resolveWorldPerformanceProfile('auto', {
    mobile: false,
    pixelRatio: 2,
    reducedMotion: false,
    hardwareConcurrency: 12,
    deviceMemory: 16,
    saveData: false,
  });

  assert.equal(profile.resolved, 'balanced');
  assert.equal(profile.targetFps, 30);
  assert.equal(profile.labels, true);
});
