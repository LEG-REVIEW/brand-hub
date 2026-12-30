'use client'

// When a session ends while a page is open (password set or changed), the next
// API call returns 401. Go to the sign-in page instead of failing silently.
if (typeof window !== 'undefined' && !window.__authRedirect) {
  window.__authRedirect = true
  const original = window.fetch
  window.fetch = async (...args) => {
    const res = await original(...args)
    const url = new URL(res.url || '/', window.location.origin)
    if (res.status === 401 && url.origin === window.location.origin && url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/auth/')) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}${window.location.hash}`
    }
    return res
  }
}

export default function AuthRedirect() {
  return null
}
