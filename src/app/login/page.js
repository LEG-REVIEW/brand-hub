'use client'
import { useState } from 'react'
import './login.css'

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      if (res.ok) {
        const next = new URLSearchParams(window.location.search).get('next') || '/'
        const to = new URL(next, window.location.origin)
        window.location.replace(to.origin === window.location.origin ? to.pathname + to.search + window.location.hash : '/')
        return
      }
      setError((await res.json()).error)
    } catch { setError('연결이 안 돼요. 다시 해주세요.') }
    setBusy(false)
  }

  return (
    <main className="auth"><form onSubmit={submit}>
      <h1>Brand Hub</h1>
      <p>팀 비밀번호를 입력해 주세요.</p>
      <input type="text" name="username" autoComplete="username" value="brandhub" readOnly hidden />
      <label>비밀번호<input type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="main" disabled={busy}>{busy ? '확인하는 중...' : '들어가기'}</button>
    </form></main>
  )
}
