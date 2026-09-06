import { NextResponse } from 'next/server';
import { canonicalHttpsRedirect } from '@/lib/site-config';

export function proxy(request: Request) {
  const redirect = canonicalHttpsRedirect(request.url);
  return redirect ? NextResponse.redirect(redirect, 308) : NextResponse.next();
}

export const config = {
  matcher: '/:path*',
};
