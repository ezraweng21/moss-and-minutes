import { beginGoogleOAuth } from '@/app/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    return await beginGoogleOAuth(request);
  } catch (error) {
    console.error('Unable to start Google sign-in.', error);
    return Response.json(
      { error: 'Google sign-in is not configured yet.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
