import { NextResponse } from 'next/server';
import { readAuth } from '../../../../lib/authStore';

export const dynamic = 'force-dynamic';

// Read by middleware. The version is random and useless without a signature.
export async function GET() {
  try {
    const auth = await readAuth();
    return NextResponse.json({ set: !!auth, version: auth?.version || null });
  } catch (err) {
    console.error('/api/auth/status error:', err);
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
