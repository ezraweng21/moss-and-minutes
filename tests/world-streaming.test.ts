import assert from 'node:assert/strict';
import test from 'node:test';

import {
  planWorldChunkStream,
  worldChunkKey,
  worldToChunkCoordinate,
} from '../components/world-streaming';

void test('maps world positions to the centered terrain chunk grid', () => {
  assert.equal(worldToChunkCoordinate(0, 24), 0);
  assert.equal(worldToChunkCoordinate(11.9, 24), 0);
  assert.equal(worldToChunkCoordinate(12.1, 24), 1);
  assert.equal(worldToChunkCoordinate(-12.1, 24), -1);
});

void test('builds square coverage in deterministic nearest-first order', () => {
  const plan = planWorldChunkStream({
    focuses: [{ cx: 2, cz: -1, buildRadius: 1, retainRadius: 2, priority: 0 }],
    loadedKeys: [],
    mapRadius: 9,
  });

  assert.equal(plan.desiredKeys.size, 9);
  assert.deepEqual(plan.toBuild[0], { cx: 2, cz: -1 });
  assert.equal(plan.retainedKeys.size, 25);
  assert.equal(plan.toUnload.length, 0);
});

void test('keeps a hysteresis ring and unloads only beyond it', () => {
  const plan = planWorldChunkStream({
    focuses: [{ cx: 0, cz: 0, buildRadius: 1, retainRadius: 2, priority: 0 }],
    loadedKeys: [worldChunkKey(0, 0), worldChunkKey(2, 0), worldChunkKey(3, 0)],
    mapRadius: 9,
  });

  assert.equal(plan.toBuild.length, 8);
  assert.deepEqual(plan.toUnload, ['3,0']);
});

void test('unions player and camera coverage without exceeding map bounds', () => {
  const plan = planWorldChunkStream({
    focuses: [
      { cx: 8, cz: 8, buildRadius: 3, retainRadius: 4, priority: 0 },
      { cx: -8, cz: -8, buildRadius: 2, retainRadius: 3, priority: 0.25 },
    ],
    loadedKeys: [],
    mapRadius: 9,
  });

  assert.ok(plan.desiredKeys.has('9,9'));
  assert.ok(plan.desiredKeys.has('-9,-9'));
  assert.equal(
    [...plan.desiredKeys].some((key) => key.includes('10')),
    false,
  );
  assert.ok(plan.desiredKeys.size < 19 * 19);
});
