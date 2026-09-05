import { env } from 'cloudflare:workers';
import { cookies } from 'next/headers';
import {
  isEmailAllowedByConfig,
  isSameOriginMutation,
} from '@/app/auth-security';
import { ensureAuthSchema } from '@/db/auth-schema';
import { getD1 } from '@/db';

export type AuthUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

type AuthSessionRow = {
  user_id: string;
  email: string;
  display_name: string | null;
  expires_at: string;
};

type OAuthFlowRow = {
  code_verifier: string;
  nonce: string;
  return_to: string;
};

type GoogleTokenResponse = {
  id_token?: string;
};

type GoogleIdTokenHeader = {
  alg?: string;
  kid?: string;
};

type GoogleIdTokenClaims = {
  iss?: string;
  aud?: string | string[];
  azp?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  nonce?: string;
  iat?: number;
  exp?: number;
};

type GoogleJwk = JsonWebKey & {
  kid?: string;
  alg?: string;
  use?: string;
};

const SESSION_COOKIE = 'moss_session';
const OAUTH_STATE_COOKIE = 'moss_oauth_state';
const GOOGLE_AUTHORIZATION_ENDPOINT =
  'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';
const OAUTH_FLOW_TTL_SECONDS = 10 * 60;
const MAX_PENDING_OAUTH_FLOWS = 24;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let jwksCache: { keys: GoogleJwk[]; expiresAt: number } | null = null;

export function googleSignInPath(returnTo = '/'): string {
  return `/auth/google?return_to=${encodeURIComponent(safeRelativeReturnPath(returnTo))}`;
}

export function googleSignOutPath(returnTo = '/'): string {
  return `/auth/signout?return_to=${encodeURIComponent(safeRelativeReturnPath(returnTo))}`;
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export async function getCurrentUser(
  request?: Request,
): Promise<AuthUser | null> {
  const rawToken = request
    ? readCookie(request.headers.get('cookie'), SESSION_COOKIE)
    : (await cookies()).get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  await ensureAuthSchema();
  const tokenHash = await sha256Base64Url(rawToken);
  const session = await getD1()
    .prepare(`SELECT user_id, email, display_name, expires_at
      FROM auth_sessions WHERE token_hash = ? AND expires_at > ?`)
    .bind(tokenHash, new Date().toISOString())
    .first<AuthSessionRow>();

  if (!session || !isEmailAllowed(session.email)) return null;
  const displayName = session.display_name?.trim() || session.email;
  return {
    userId: session.user_id,
    email: session.email,
    fullName: session.display_name,
    displayName,
  };
}

export async function beginGoogleOAuth(request: Request): Promise<Response> {
  const origin = appOrigin(request);
  if (!isSameOriginMutation(request, origin)) return rejectedMutationResponse();
  requireGoogleConfiguration();
  await ensureAuthSchema();

  const requestUrl = new URL(request.url);
  const returnTo = safeRelativeReturnPath(
    requestUrl.searchParams.get('return_to') ?? '/',
  );
  const state = randomBase64Url(32);
  const verifier = randomBase64Url(64);
  const nonce = randomBase64Url(32);
  const stateHash = await sha256Base64Url(state);
  const challenge = await sha256Base64Url(verifier);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OAUTH_FLOW_TTL_SECONDS * 1000);
  const db = getD1();

  await db.batch([
    db
      .prepare('DELETE FROM oauth_flows WHERE expires_at <= ?')
      .bind(now.toISOString()),
    db
      .prepare('DELETE FROM auth_sessions WHERE expires_at <= ?')
      .bind(now.toISOString()),
    db
      .prepare(`INSERT INTO oauth_flows
      (state_hash, code_verifier, nonce, return_to, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        stateHash,
        verifier,
        nonce,
        returnTo,
        now.toISOString(),
        expiresAt.toISOString(),
      ),
    db.prepare(`DELETE FROM oauth_flows
      WHERE state_hash NOT IN (
        SELECT state_hash FROM oauth_flows
        ORDER BY created_at DESC, rowid DESC
        LIMIT ${MAX_PENDING_OAUTH_FLOWS}
      )`),
  ]);

  const callbackUrl = new URL('/auth/google/callback', origin).toString();
  const googleUrl = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
  googleUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  googleUrl.searchParams.set('redirect_uri', callbackUrl);
  googleUrl.searchParams.set('response_type', 'code');
  googleUrl.searchParams.set('scope', 'openid email profile');
  googleUrl.searchParams.set('state', state);
  googleUrl.searchParams.set('nonce', nonce);
  googleUrl.searchParams.set('code_challenge', challenge);
  googleUrl.searchParams.set('code_challenge_method', 'S256');
  googleUrl.searchParams.set('prompt', 'select_account');
  googleUrl.searchParams.set('access_type', 'online');

  const response = redirectResponse(googleUrl.toString(), 303);
  response.headers.append(
    'Set-Cookie',
    serializeCookie(OAUTH_STATE_COOKIE, state, {
      maxAge: OAUTH_FLOW_TTL_SECONDS,
      secure: new URL(origin).protocol === 'https:',
    }),
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function completeGoogleOAuth(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const state = requestUrl.searchParams.get('state') ?? '';
  const stateCookie =
    readCookie(request.headers.get('cookie'), OAUTH_STATE_COOKIE) ?? '';
  const origin = appOrigin(request);

  if (!state || !stateCookie || !constantTimeEqual(state, stateCookie)) {
    return authFailureRedirect(origin, request, 'invalid_state');
  }

  const issuer = requestUrl.searchParams.get('iss');
  if (
    issuer &&
    issuer !== 'https://accounts.google.com' &&
    issuer !== 'accounts.google.com'
  ) {
    return authFailureRedirect(origin, request, 'invalid_issuer');
  }

  await ensureAuthSchema();
  const stateHash = await sha256Base64Url(state);
  const flow = await getD1()
    .prepare(`DELETE FROM oauth_flows
      WHERE state_hash = ? AND expires_at > ?
      RETURNING code_verifier, nonce, return_to`)
    .bind(stateHash, new Date().toISOString())
    .first<OAuthFlowRow>();

  if (!flow) return authFailureRedirect(origin, request, 'expired_state');
  if (requestUrl.searchParams.has('error')) {
    return authFailureRedirect(origin, request, 'google_denied');
  }

  const code = requestUrl.searchParams.get('code');
  if (!code) return authFailureRedirect(origin, request, 'missing_code');

  try {
    requireGoogleConfiguration();
    const callbackUrl = new URL('/auth/google/callback', origin).toString();
    const tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code,
        code_verifier: flow.code_verifier,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
      }),
    });

    if (!tokenResponse.ok) {
      throw new Error(
        `Google token exchange failed with status ${tokenResponse.status}.`,
      );
    }
    const tokenBody = (await tokenResponse.json()) as GoogleTokenResponse;
    if (!tokenBody.id_token)
      throw new Error('Google did not return an ID token.');

    const identity = await verifyGoogleIdToken(
      tokenBody.id_token,
      env.GOOGLE_CLIENT_ID,
      flow.nonce,
    );
    if (!isEmailAllowed(identity.email)) {
      return authFailureRedirect(origin, request, 'account_not_allowed');
    }

    const sessionToken = randomBase64Url(32);
    const tokenHash = await sha256Base64Url(sessionToken);
    const now = new Date();
    const ttlSeconds = sessionTtlSeconds();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const email = identity.email.toLowerCase();
    const displayName = identity.name?.trim() || email;

    await getD1()
      .prepare(`INSERT INTO auth_sessions
        (token_hash, user_id, email, display_name, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        tokenHash,
        `google:${identity.sub}`,
        email,
        displayName,
        now.toISOString(),
        expiresAt.toISOString(),
      )
      .run();

    const destination = new URL(safeRelativeReturnPath(flow.return_to), origin);
    const response = redirectResponse(destination.toString(), 303);
    response.headers.append(
      'Set-Cookie',
      clearCookie(OAUTH_STATE_COOKIE, request),
    );
    response.headers.append(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE, sessionToken, {
        maxAge: ttlSeconds,
        secure: new URL(origin).protocol === 'https:',
      }),
    );
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    console.error('Google sign-in failed.', error);
    return authFailureRedirect(origin, request, 'authentication_failed');
  }
}

export async function endSession(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request, appOrigin(request))) {
    return rejectedMutationResponse();
  }
  await ensureAuthSchema();
  const token = readCookie(request.headers.get('cookie'), SESSION_COOKIE);
  if (token) {
    await getD1()
      .prepare('DELETE FROM auth_sessions WHERE token_hash = ?')
      .bind(await sha256Base64Url(token))
      .run();
  }

  const requestUrl = new URL(request.url);
  const returnTo = safeRelativeReturnPath(
    requestUrl.searchParams.get('return_to') ?? '/',
  );
  const response = redirectResponse(
    new URL(returnTo, appOrigin(request)).toString(),
    303,
  );
  response.headers.append('Set-Cookie', clearCookie(SESSION_COOKIE, request));
  response.headers.append(
    'Set-Cookie',
    clearCookie(OAUTH_STATE_COOKIE, request),
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

async function verifyGoogleIdToken(
  idToken: string,
  clientId: string,
  expectedNonce: string,
): Promise<{ sub: string; email: string; name: string | null }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed Google ID token.');

  const header = parseJwtPart<GoogleIdTokenHeader>(parts[0]);
  const claims = parseJwtPart<GoogleIdTokenClaims>(parts[1]);
  if (header.alg !== 'RS256' || !header.kid)
    throw new Error('Unsupported Google ID token.');

  let key = (await googleJwks()).find(
    (candidate) => candidate.kid === header.kid,
  );
  if (!key)
    key = (await googleJwks(true)).find(
      (candidate) => candidate.kid === header.kid,
    );
  if (!key) throw new Error('Google signing key was not found.');

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    key,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const validSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    base64UrlToBytes(parts[2]),
    encoder.encode(`${parts[0]}.${parts[1]}`),
  );
  if (!validSignature)
    throw new Error('Google ID token signature was invalid.');

  const now = Math.floor(Date.now() / 1000);
  if (
    claims.iss !== 'https://accounts.google.com' &&
    claims.iss !== 'accounts.google.com'
  ) {
    throw new Error('Google ID token issuer was invalid.');
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId))
    throw new Error('Google ID token audience was invalid.');
  if (audiences.length > 1 && claims.azp !== clientId) {
    throw new Error('Google ID token authorized party was invalid.');
  }
  if (!claims.exp || claims.exp < now - 30)
    throw new Error('Google ID token expired.');
  if (!claims.iat || claims.iat > now + 300)
    throw new Error('Google ID token issue time was invalid.');
  if (!claims.nonce || !constantTimeEqual(claims.nonce, expectedNonce)) {
    throw new Error('Google ID token nonce was invalid.');
  }
  if (!claims.sub || !claims.email || claims.email_verified !== true) {
    throw new Error('Google account did not provide a verified identity.');
  }

  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name?.trim() || null,
  };
}

async function googleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && jwksCache && jwksCache.expiresAt > Date.now())
    return jwksCache.keys;

  const response = await fetch(GOOGLE_JWKS_ENDPOINT, {
    headers: { Accept: 'application/json' },
    cf: { cacheTtl: 3600, cacheEverything: true },
  });
  if (!response.ok)
    throw new Error(
      `Google signing keys failed with status ${response.status}.`,
    );
  const body = (await response.json()) as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error('Google signing keys were unavailable.');
  }

  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] ?? 3600);
  jwksCache = {
    keys: body.keys,
    expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 21_600)) * 1000,
  };
  return body.keys;
}

function requireGoogleConfiguration() {
  if (!isGoogleAuthConfigured()) {
    throw new Error(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.',
    );
  }
}

function isEmailAllowed(email: string): boolean {
  return isEmailAllowedByConfig(email, env.ALLOWED_EMAILS);
}

function sessionTtlSeconds(): number {
  const days = Number(env.SESSION_TTL_DAYS ?? 30);
  const safeDays = Number.isFinite(days)
    ? Math.max(1, Math.min(90, Math.floor(days)))
    : 30;
  return safeDays * 24 * 60 * 60;
}

function appOrigin(request: Request): string {
  if (env.APP_ORIGIN?.trim()) {
    const configured = new URL(env.APP_ORIGIN);
    if (!['http:', 'https:'].includes(configured.protocol)) {
      throw new Error('APP_ORIGIN must use http or https.');
    }
    return configured.origin;
  }
  return new URL(request.url).origin;
}

function authFailureRedirect(
  origin: string,
  request: Request,
  code: string,
): Response {
  const url = new URL('/', origin);
  url.searchParams.set('auth_error', code);
  const response = redirectResponse(url.toString(), 303);
  response.headers.append(
    'Set-Cookie',
    clearCookie(OAUTH_STATE_COOKIE, request),
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

function rejectedMutationResponse(): Response {
  return Response.json(
    { error: 'This request must come from the Moss & Minutes page.' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}

function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  try {
    const url = new URL(value, 'https://app.local');
    if (url.origin !== 'https://app.local') return '/';
    if (url.pathname.startsWith('/auth/')) return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [rawName, ...rawValue] = part.trim().split('=');
    if (rawName === name) return rawValue.join('=') || null;
  }
  return null;
}

function redirectResponse(location: string, status: 302 | 303): Response {
  return new Response(null, { status, headers: { Location: location } });
}

function serializeCookie(
  name: string,
  value: string,
  options: { maxAge: number; secure: boolean },
): string {
  const attributes = [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(options.maxAge))}`,
  ];
  if (options.secure) attributes.push('Secure');
  return attributes.join('; ');
}

function clearCookie(name: string, request: Request): string {
  return serializeCookie(name, '', {
    maxAge: 0,
    secure: new URL(appOrigin(request)).protocol === 'https:',
  });
}

function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return bytesToBase64Url(new Uint8Array(digest));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function parseJwtPart<T>(value: string): T {
  try {
    return JSON.parse(decoder.decode(base64UrlToBytes(value))) as T;
  } catch {
    throw new Error('Malformed Google ID token payload.');
  }
}

function constantTimeEqual(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let mismatch = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    mismatch |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}
