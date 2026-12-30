import { NextResponse } from 'next/server';
import { checkPassword, countFailure, readAuth, tooMany } from '../../../../lib/authStore';
import { signedIn } from '../../../../lib/sessionCookie';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (tooMany(request)) return NextResponse.json({ error: '여러 번 틀렸어요. 10분 뒤에 다시 해주세요.' }, { status: 429 });
    const { password } = await request.json();
    const auth = await readAuth();
    if (!auth) return NextResponse.json({ error: '아직 비밀번호가 설정되지 않았어요.' }, { status: 409 });
    if (!(await checkPassword(auth, password))) {
      countFailure(request);
      return NextResponse.json({ error: '비밀번호가 맞지 않아요.' }, { status: 401 });
    }
    return signedIn(auth.version);
  } catch (err) {
    console.error('/api/auth/login error:', err);
    return NextResponse.json({ error: '지금은 로그인할 수 없어요. 잠시 뒤에 다시 해주세요.' }, { status: 500 });
  }
}
