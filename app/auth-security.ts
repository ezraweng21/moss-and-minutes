export function isSameOriginMutation(
  request: Request,
  expectedOrigin: string,
  allowedMethods: readonly string[] = ['POST'],
): boolean {
  if (!allowedMethods.includes(request.method.toUpperCase())) return false;

  let canonicalOrigin: string;
  try {
    canonicalOrigin = new URL(expectedOrigin).origin;
  } catch {
    return false;
  }

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return false;

  const suppliedOrigin = request.headers.get('origin');
  if (suppliedOrigin) {
    try {
      return new URL(suppliedOrigin).origin === canonicalOrigin;
    } catch {
      return false;
    }
  }

  const referrer = request.headers.get('referer');
  if (!referrer) return false;
  try {
    return new URL(referrer).origin === canonicalOrigin;
  } catch {
    return false;
  }
}

export function isEmailAllowedByConfig(
  email: string,
  configured: string | null | undefined,
): boolean {
  if (!configured?.trim()) return false;
  const allowed = configured
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const candidate = email.trim().toLowerCase();
  return (
    allowed.includes('*') ||
    (candidate.length > 0 && allowed.includes(candidate))
  );
}
