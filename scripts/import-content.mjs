// Copies a local content tool (inera-content-hub, ugly-rice-content) into the
// content page. Items that already exist are skipped, so it is safe to rerun.
//   node scripts/import-content.mjs <tool folder> <client id> [base url]
// AUTH: SETUP_TOKEN (before the first password is set) or COOKIE.
import fs from 'fs/promises'
import path from 'path'

const [dir, client, base = 'http://localhost:3000'] = process.argv.slice(2)
if (!dir || !client) throw new Error('usage: import-content.mjs <tool folder> <client id> [base url]')
const db = JSON.parse(await fs.readFile(path.join(dir, 'data/db.json'), 'utf8'))
const auth = process.env.SETUP_TOKEN ? { 'x-setup-token': process.env.SETUP_TOKEN } : { cookie: process.env.COOKIE || '' }
const pid = (id) => `${client}-${id}`
const have = new Set((await (await fetch(`${base}/api/content`, { headers: auth })).json()).items.map((i) => i.id))

async function create(body) {
  if (have.has(body.id)) return 0
  const res = await fetch(`${base}/api/content`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ client, ...body }) })
  if (!res.ok) throw new Error(`${body.id}: ${res.status} ${await res.text()}`)
  return 1
}

const count = { post: 0, check: 0, comment: 0, event: 0, image: 0 }
for (const p of db.posts) {
  if (have.has(pid(p.id))) continue
  const folder = path.join(dir, 'public/slides', p.id)
  const files = (await fs.readdir(folder).catch(() => [])).filter((f) => /^\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b))
  const images = []
  for (const f of files) {
    const res = await fetch(`${base}/api/content/upload?client=${client}`, { method: 'POST', headers: { ...auth, 'Content-Type': 'image/jpeg' }, body: await fs.readFile(path.join(folder, f)) })
    if (!res.ok) throw new Error(`${p.id}/${f}: ${res.status} ${await res.text()}`)
    images.push((await res.json()).ref)
    count.image++
  }
  count.post += await create({ ...p, status: p.status === 'approved' ? 'scheduled' : p.status, kind: 'post', id: pid(p.id), images })
}
for (const k of db.checks) {
  const spots = k.spots && Object.fromEntries(Object.entries(k.spots).map(([id, s]) => [pid(id), s]))
  count.check += await create({ ...k, kind: 'check', id: `${client}-check-${k.id}`, posts: k.posts.map(pid), ...(spots ? { spots } : {}) })
}
for (const c of db.comments) count.comment += await create({ ...c, createdAt: c.created, kind: 'comment', id: `${client}-comment-${c.id}`, post: c.post ? pid(c.post) : '' })
for (const [i, e] of (db.events || []).entries()) count.event += await create({ ...e, kind: 'event', id: `${client}-event-${i}` })
console.log(client, count)
