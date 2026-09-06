import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canonicalHttpsRedirect,
  resolveApplicationOrigin,
  SITE_ORIGIN,
} from '../lib/site-config';

void test('production HTTP requests redirect to the canonical HTTPS URL', () => {
  assert.equal(
    canonicalHttpsRedirect(
      'http://moss-and-minutes.ezwhallway.workers.dev/path?q=1',
    )?.toString(),
    `${SITE_ORIGIN}/path?q=1`,
  );
});

void test('canonical HTTPS and local development requests pass through', () => {
  assert.equal(canonicalHttpsRedirect(`${SITE_ORIGIN}/`), null);
  assert.equal(canonicalHttpsRedirect('http://localhost:5173/'), null);
});

void test('canonical HTTPS never redirects to itself', () => {
  assert.equal(canonicalHttpsRedirect(`${SITE_ORIGIN}/path?q=1`), null);
});

void test('the production origin does not break local development', () => {
  assert.equal(
    resolveApplicationOrigin('http://localhost:5173/api/world', SITE_ORIGIN),
    'http://localhost:5173',
  );
  assert.equal(
    resolveApplicationOrigin(
      'https://untrusted.example/api/world',
      SITE_ORIGIN,
    ),
    SITE_ORIGIN,
  );
  assert.throws(() =>
    resolveApplicationOrigin(
      'https://untrusted.example/',
      'javascript:alert(1)',
    ),
  );
});
