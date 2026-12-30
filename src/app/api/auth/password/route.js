import { NextResponse } from 'next/server';
import { checkPassword, countFailure, readAuth, setPassword, tooMany } from '../../../../lib/authStore';
import { isSetupToken } from '../../../../lib/session';
import { signedIn } from '../../../../lib/sessionCookie';

export const dynamic = 'force-dynamic';

// First password: { token, password }, only while none is set.
// Later changes:  { current, password }.
export async function POST(request) {
  try {
    if (tooMany(request)) return NextResponse.json({ error: '여러 번 틀렸어요. 10분 뒤에 다시 해주세요.' }, { status: 429 });
    const { token, current, password } = await request.json();
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) return NextResponse.json({ error: '비밀번호는 8자 이상이어야 해요.' }, { status: 400 });
    const auth = await readAuth();
    if (auth ? !(await checkPassword(auth, current)) : !(await isSetupToken(token))) {
      countFailure(request);
      return NextResponse.json({ error: auth ? (token ? '이미 비밀번호가 설정돼 있어요. 이 링크는 더 쓸 수 없어요.' : '지금 비밀번호가 맞지 않아요.') : '설정 링크가 맞지 않아요.' }, { status: 401 });
    }
    return signedIn((await setPassword(password)).version);
  } catch (err) {
    console.error('/api/auth/password error:', err);
    return NextResponse.json({ error: '저장하지 못했어요. 잠시 뒤에 다시 해주세요.' }, { status: 500 });
  }
}
