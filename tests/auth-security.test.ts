import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isEmailAllowedByConfig,
  isSameOriginMutation,
} from '../app/auth-security';

const APP_ORIGIN = 'https://moss-and-minutes.example';

function mutationRequest(
  headers: Record<string, string>,
  method: 'GET' | 'POST' = 'POST',
) {
  return new Request(`${APP_ORIGIN}/auth/google`, { method, headers });
}

void test('auth mutations require POST from the configured application origin', () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Origin: APP_ORIGIN, 'Sec-Fetch-Site': 'same-origin' }),
      APP_ORIGIN,
    ),
    true,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Referer: `${APP_ORIGIN}/timer` }),
      APP_ORIGIN,
    ),
    true,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Origin: APP_ORIGIN }, 'GET'),
      APP_ORIGIN,
    ),
    false,
  );
});

void test('auth mutations reject cross-site, missing, and malformed origins', () => {
  assert.equal(
    isSameOriginMutation(
      mutationRequest({
        Origin: APP_ORIGIN,
        'Sec-Fetch-Site': 'cross-site',
      }),
      APP_ORIGIN,
    ),
    false,
  );
  assert.equal(
    isSameOriginMutation(
      mutationRequest({ Origin: 'https://attacker.example' }),
      APP_ORIGIN,
    ),
    false,
  );
  assert.equal(isSameOriginMutation(mutationRequest({}), APP_ORIGIN), false);
  assert.equal(
    isSameOriginMutation(mutationRequest({ Origin: 'not a url' }), APP_ORIGIN),
    false,
  );
});

void test('non-POST mutations must opt into their exact method', () => {
  const request = new Request(`${APP_ORIGIN}/api/world`, {
    method: 'PUT',
    headers: { Origin: APP_ORIGIN },
  });
  assert.equal(isSameOriginMutation(request, APP_ORIGIN), false);
  assert.equal(isSameOriginMutation(request, APP_ORIGIN, ['PUT']), true);
  assert.equal(isSameOriginMutation(request, APP_ORIGIN, ['PATCH']), false);
});

void test('the email allowlist fails closed and remains explicit', () => {
  assert.equal(isEmailAllowedByConfig('owner@example.com', undefined), false);
  assert.equal(isEmailAllowedByConfig('owner@example.com', ''), false);
  assert.equal(isEmailAllowedByConfig('owner@example.com', ' , '), false);
  assert.equal(
    isEmailAllowedByConfig(
      'OWNER@example.com',
      'friend@example.com, owner@example.com',
    ),
    true,
  );
  assert.equal(isEmailAllowedByConfig('anyone@example.com', '*'), true);
  assert.equal(
    isEmailAllowedByConfig('stranger@example.com', 'owner@example.com'),
    false,
  );
});
