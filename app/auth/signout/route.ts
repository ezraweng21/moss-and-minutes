import { endSession } from '@/app/auth';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    { error: 'Use POST to sign out.' },
    {
      status: 405,
      headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
    },
  );
}

export async function POST(request: Request) {
  return endSession(request);
}
