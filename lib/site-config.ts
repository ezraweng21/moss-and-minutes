export const SITE_ORIGIN = 'https://moss-and-minutes.ezwhallway.workers.dev';

export function resolveApplicationOrigin(
  requestUrl: string,
  configuredOrigin: string | null | undefined,
): string {
  const request = new URL(requestUrl);
  if (
    request.hostname === 'localhost' ||
    request.hostname === '127.0.0.1' ||
    request.hostname === '[::1]'
  )
    return request.origin;
  if (!configuredOrigin?.trim()) return request.origin;

  const configured = new URL(configuredOrigin);
  if (!['http:', 'https:'].includes(configured.protocol))
    throw new Error('APP_ORIGIN must use http or https.');
  return configured.origin;
}

export function canonicalHttpsRedirect(requestUrl: string): URL | null {
  const request = new URL(requestUrl);
  const canonical = new URL(SITE_ORIGIN);
  if (request.hostname !== canonical.hostname) return null;

  if (request.protocol !== 'http:') return null;

  canonical.pathname = request.pathname;
  canonical.search = request.search;
  return canonical;
}
