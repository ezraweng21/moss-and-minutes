import assert from 'node:assert/strict';
import test from 'node:test';

import {
  lockOrbitRigToAnchor,
  PIP_ORBIT_TARGET_HEIGHT,
  setPipOrbitAnchor,
  type MutablePoint3,
} from '../components/orbit-camera';

function point(x: number, y: number, z: number): MutablePoint3 {
  return { x, y, z };
}

function offset(a: MutablePoint3, b: MutablePoint3) {
  return point(a.x - b.x, a.y - b.y, a.z - b.z);
}

function assertPointClose(actual: MutablePoint3, expected: MutablePoint3) {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-10);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-10);
  assert.ok(Math.abs(actual.z - expected.z) < 1e-10);
}

void test('the opening camera moves from the district center to Pip without changing its orbit', () => {
  const camera = point(28, 22, 36);
  const target = point(0, 1.1, 0);
  const originalOrbit = offset(camera, target);
  const pip = point(7.4, 0.8, 5.6);
  const anchor = setPipOrbitAnchor(point(0, 0, 0), pip);

  lockOrbitRigToAnchor(camera, target, anchor);

  assert.deepEqual(target, anchor);
  assert.deepEqual(offset(camera, target), originalOrbit);
  assert.equal(target.y, pip.y + PIP_ORBIT_TARGET_HEIGHT);
});

void test('repeated walking and vertical movement keep an exact Pip-centered target', () => {
  const camera = point(20, 12, 26);
  const target = point(0, PIP_ORBIT_TARGET_HEIGHT, 0);
  const originalOrbit = offset(camera, target);
  const anchor = point(0, 0, 0);

  for (const pip of [
    point(1.2, 0.1, -0.8),
    point(5.5, 2.4, 7.9),
    point(-42, 11.2, 68),
  ]) {
    setPipOrbitAnchor(anchor, pip);
    lockOrbitRigToAnchor(camera, target, anchor);
    assert.deepEqual(target, anchor);
    assertPointClose(offset(camera, target), originalOrbit);
  }
});

void test('the lock repairs injected target drift while preserving the current view', () => {
  const camera = point(31, 17, -9);
  const target = point(12, 3, -2);
  const currentOrbit = offset(camera, target);
  const anchor = point(-4, 5, 18);

  lockOrbitRigToAnchor(camera, target, anchor);

  assert.deepEqual(target, anchor);
  assert.deepEqual(offset(camera, target), currentOrbit);
});

void test('first-person return can retarget without translating its freshly placed camera', () => {
  const camera = point(8, 5.4, 8);
  const originalCamera = { ...camera };
  const target = point(-30, 1, 12);
  const anchor = point(0, PIP_ORBIT_TARGET_HEIGHT, 0);

  lockOrbitRigToAnchor(camera, target, anchor, false);

  assert.deepEqual(camera, originalCamera);
  assert.deepEqual(target, anchor);
});
