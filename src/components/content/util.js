import { blobRefToUrl } from '../../lib/attachments'

// In working order. review = handed to the client or a coworker.
export const STATUS = { idea: '기획', draft: '디자인 중', review: '검토 중', scheduled: '스케줄링', posted: '게시됨' }
export const FORMATS = ['사진', '여러 장', '스토리', '릴스']
export const SHARE = '피드 공유' // label of a story that reshares a feed post
export const TYPES = ['브랜딩', '메뉴', '제품', '교육', '행사', '프로모션']
export const DOW = '일월화수목금토'

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const day = (s) => new Date(s + 'T12:00')
export const nice = (s) => (s ? `${day(s).getMonth() + 1}월 ${day(s).getDate()}일 (${DOW[day(s).getDay()]})` : '날짜 없음')
export const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id)
export const imgUrl = (ref) => blobRefToUrl(ref || '') || ref
export const missing = (p) => [...new Set((p.caption || '').match(/\[[^\]\n]+\]/g) || [])]

// Links in post.links that open the scheduled post in Meta Business Suite.
// Once it is published that editor is gone, so they open the published list.
const META = 'https://business.facebook.com/'
export const isMeta = (l) => (l[1] || '').startsWith(META)
export const metaLinks = (p) => {
  const live = p.status === 'posted' || (p.date && p.date < iso(new Date()))
  return (p.links || []).filter(isMeta).map(([name, url]) => {
    const q = new URL(url).searchParams
    return [name, live ? `${META}latest/posts/published_posts/?asset_id=${q.get('asset_id')}&business_id=${q.get('business_id')}` : url]
  })
}

export async function api(method, body, query = '') {
  const res = await fetch('/api/content' + query, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || res.statusText)
  return json
}

// Shrinks to 1440px wide and re-encodes as JPEG, so uploads stay well under
// Vercel's 4.5 MB request limit. Small JPEGs are sent untouched.
export async function uploadImage(file, client) {
  let body = file
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`${file.name}: 열 수 없는 사진이에요. JPG나 PNG로 바꿔 주세요.`)
  }
  if (file.type !== 'image/jpeg' || bitmap.width > 1440 || file.size > 1.5e6) {
    const scale = Math.min(1, 1440 / bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    body = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))
  }
  const res = await fetch('/api/content/upload?client=' + encodeURIComponent(client), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || '사진을 올리지 못했어요')
  return json.ref
}

// Minimal ZIP (stored, no compression: the images are already compressed).
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc32 = (b) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }
export function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []
  let offset = 0
  for (const { name, data } of files) {
    const n = enc.encode(name), crc = crc32(data)
    const head = (sig, extra) => {
      const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0
      const u16 = (x) => { v.setUint16(p, x, true); p += 2 }, u32 = (x) => { v.setUint32(p, x, true); p += 4 }
      u32(sig); if (extra) u16(20)
      u16(20); u16(0x800); u16(0); u16(0); u16(33); u32(crc); u32(data.length); u32(data.length); u16(n.length); u16(0)
      if (extra) { u16(0); u16(0); u16(0); u32(0); u32(offset) }
      return new Uint8Array(v.buffer)
    }
    central.push(head(0x02014b50, true), n)
    parts.push(head(0x04034b50, false), n, data)
    offset += 30 + n.length + data.length
  }
  const size = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' })
}
