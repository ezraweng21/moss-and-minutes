import { endSession } from '@/app/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return endSession(request);
}

export async function POST(request: Request) {
  return endSession(request);
}
