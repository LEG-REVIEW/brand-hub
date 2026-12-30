'use client'
import { useEffect, useState } from 'react'
import '../login/login.css'

// With a setup token in the URL hash: sets the first password.
// Otherwise: changes it (asks for the current one).
export default function PasswordPage() {
  const [token, setToken] = useState(null)
  const [form, setForm] = useState({ current: '', password: '', again: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setToken(window.location.hash.slice(1)), [])
  if (token === null) return <main className="auth" />

  const input = (k, label, auto) => <label>{label}<input type="password" autoComplete={auto} required minLength={k === 'current' ? undefined : 8} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>
  const submit = async (e) => {
    e.preventDefault()
    if (form.password !== form.again) return setError('새 비밀번호 두 개가 서로 달라요.')
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(token ? { token, password: form.password } : { current: form.current, password: form.password }) })
      if (res.ok) return window.location.replace(token ? '/content' : '/')
      setError((await res.json()).error)
    } catch { setError('연결이 안 돼요. 다시 해주세요.') }
    setBusy(false)
  }
  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.replace('/login') }

  return (
    <main className="auth"><form onSubmit={submit}>
      <h1>{token ? 'Brand Hub 비밀번호 정하기' : '비밀번호 바꾸기'}</h1>
      <p>{token ? '팀원이 함께 쓰는 비밀번호예요. 저장하면 바로 Brand Hub 전체가 잠겨요.' : '바꾸면 모든 기기에서 로그아웃돼요. 새 비밀번호를 팀에 알려주세요.'}</p>
      <input type="text" name="username" autoComplete="username" value="brandhub" readOnly hidden />
      {!token && input('current', '지금 비밀번호', 'current-password')}
      {input('password', '새 비밀번호 (8자 이상)', 'new-password')}
      {input('again', '한 번 더', 'new-password')}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="main" disabled={busy}>{busy ? '저장하는 중...' : '저장'}</button>
      {!token && <button type="button" className="plain" onClick={logout}>이 기기에서 로그아웃</button>}
      {!token && <a href="/">Brand Hub로 돌아가기</a>}
    </form></main>
  )
}
