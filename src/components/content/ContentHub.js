'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { contentClients, clientInfo } from '../../app/contentClients'
import { getCanadianHolidays } from '../../lib/canadianHolidays'
import { TEAM_MEMBERS } from '../../lib/teamMembers'
import PostDetail from './PostDetail'
import UploadModal from './UploadModal'
import { CheckRow, CommentRow, Thumb } from './Rows'
import { DOW, STATUS, api, byDate, day, iso, metaLinks, nice, SHARE } from './util'

const PER_DAY = 3 // cards shown in a calendar day before "더보기"
import './content.css'

const TABS = [['calendar', '캘린더'], ['feed', '피드'], ['holiday', '홀리데이'], ['checks', '확인할 것'], ['comments', '코멘트']]
const parseHash = () => {
  const [, view = 'calendar', id = '', slide = '1'] = decodeURIComponent(window.location.hash).split('/')
  return { view: view || 'calendar', id, slide: Math.max(1, +slide || 1) }
}

export default function ContentHub() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [route, setRoute] = useState(parseHash)
  const [client, setClient] = useState(() => new URLSearchParams(window.location.search).get('client') || sessionStorage.getItem('content-client') || 'all')
  const [month, setMonth] = useState(null)
  const [statuses, setStatuses] = useState([]) // calendar filter; empty = all
  const [upload, setUpload] = useState(null)
  const [toastText, setToast] = useState('')
  const [me, setMe] = useState(() => localStorage.getItem('brandhub_identity') || '')
  const [archived, setArchived] = useState({})
  const timer = useRef()

  const toast = useCallback((t) => { setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 2600) }, [])
  const load = useCallback(async () => {
    try { setItems((await api('GET')).items); setError('') } catch (e) { setError(e.message) }
  }, [])

  useEffect(() => {
    load()
    fetch('/api/client-status').then((r) => (r.ok ? r.json() : {})).then((d) => setArchived(d.status || {})).catch(() => {})
    const onHash = () => { setRoute(parseHash()); window.scrollTo(0, 0) }
    // Pick up teammates' changes when coming back to the tab, but never while typing.
    const refresh = () => { if (!document.hidden && !document.activeElement?.closest('input,textarea,select')) load() }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('focus', refresh)
    const every = setInterval(refresh, 60000)
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('focus', refresh); clearInterval(every) }
  }, [load])
  useEffect(() => { sessionStorage.setItem('content-client', client) }, [client])

  const actions = useMemo(() => ({
    toast,
    async update(id, changes) {
      try { const { item } = await api('PATCH', { id, ...changes }); setItems((all) => all.map((x) => (x.id === id ? item : x))); return item }
      catch (e) { toast('저장하지 못했어요: ' + e.message); throw e }
    },
    async create(body) {
      try { const { item } = await api('POST', body); setItems((all) => [...all, item]); return item }
      catch (e) { toast('저장하지 못했어요: ' + e.message); throw e }
    },
    async remove(id) {
      try { await api('DELETE', null, '?id=' + encodeURIComponent(id)); setItems((all) => all.filter((x) => x.id !== id)) }
      catch (e) { toast('지우지 못했어요: ' + e.message); throw e }
    },
  }), [toast])

  if (!items) return <div className="cc"><main>{error ? <p>내용을 불러오지 못했어요: {error} <button onClick={load}>다시 시도</button></p> : <p className="note">불러오는 중...</p>}</main></div>

  const all = {
    posts: items.filter((i) => i.kind === 'post').sort(byDate),
    comments: items.filter((i) => i.kind === 'comment'),
    checks: items.filter((i) => i.kind === 'check'),
    events: items.filter((i) => i.kind === 'event'),
  }
  const mine = (l) => (client === 'all' ? l : l.filter((i) => i.client === client))
  const data = { posts: mine(all.posts), comments: mine(all.comments), checks: mine(all.checks), events: mine(all.events) }
  const withPosts = [...new Set(all.posts.map((p) => p.client))].map(clientInfo).sort((a, b) => a.name.localeCompare(b.name))
  // The feed leaves out clients whose only posts are holiday ones.
  const inFeed = (id) => all.posts.some((p) => p.client === id && !p.holiday)
  const chips = route.view === 'feed' ? withPosts.filter((c) => inFeed(c.id)) : withPosts
  const count = (id) => all.posts.filter((p) => p.client === id).length
  const active = contentClients.filter((c) => (c.id in archived ? archived[c.id] : c.active !== false))
  const openCount = { checks: data.checks.filter((c) => c.status === 'open').length, comments: data.comments.filter((c) => c.status === 'open').length }
  const post = route.view === 'post' && all.posts.find((p) => p.id === route.id)
  const pickMe = (name) => { setMe(name); if (name) localStorage.setItem('brandhub_identity', name) }
  const ctx = { all, data, client, actions, me, setClient }

  return (
    <div className="cc">
      <header>
        <a className="brand" href="#/calendar">콘텐츠</a>
        <nav>{TABS.map(([v, t]) => <a key={v} href={'#/' + v} className={route.view === v || (v === 'calendar' && route.view === 'post') ? 'on' : ''}>{t}{openCount[v] ? <b>{openCount[v]}</b> : null}</a>)}</nav>
        <a className="ghost" href="/">Brand Hub</a>
        <a className="ghost" href="/tasks">태스크</a>
        <select className="who" value={me} onChange={(e) => pickMe(e.target.value)} aria-label="내 이름"><option value="">내 이름 선택</option>{TEAM_MEMBERS.map((n) => <option key={n}>{n}</option>)}</select>
        <button className="gold" onClick={() => setUpload({ client: client === 'all' ? '' : client })}>포스트 올리기</button>
      </header>
      <main>
        {route.view !== 'post' && (
          <div className="clients" role="group" aria-label="클라이언트">
            <button className={client === 'all' ? 'on' : ''} onClick={() => setClient('all')}>전체 <small>{chips.reduce((n, c) => n + count(c.id), 0)}</small></button>
            {chips.map((c) => <button key={c.id} className={client === c.id ? 'on' : ''} onClick={() => setClient(c.id)}><i style={{ background: c.color }} />{c.name} <small>{count(c.id)}</small></button>)}
            {client !== 'all' && !chips.some((c) => c.id === client) && <button className="on">{clientInfo(client).name} <small>{count(client)}</small></button>}
          </div>
        )}
        {error && <p className="miss">새로고침하지 못했어요: {error}</p>}
        {route.view === 'post'
          ? post ? <PostDetail key={post.id} post={post} slide={route.slide} ctx={ctx} /> : <p>이 포스트를 찾지 못했어요. <a className="link" href="#/calendar">캘린더로 돌아가기</a></p>
          : route.view === 'feed' ? <Feed ctx={ctx} inFeed={inFeed} />
          : route.view === 'holiday' ? <Holiday ctx={ctx} />
          : route.view === 'checks' ? <Checks ctx={ctx} />
          : route.view === 'comments' ? <Comments ctx={ctx} />
          : <Calendar ctx={ctx} month={month} setMonth={setMonth} statuses={statuses} setStatuses={setStatuses} openUpload={(o) => setUpload({ client: client === 'all' ? '' : client, ...o })} />}
      </main>
      {upload && <UploadModal start={upload} clients={[...withPosts, ...active.filter((c) => !withPosts.some((w) => w.id === c.id))]} actions={actions} me={me} close={() => setUpload(null)} done={(c, date) => { setUpload(null); setStatuses([]); if (client !== 'all') setClient(c); if (date) setMonth(day(date.slice(0, 7) + '-01')); window.location.hash = '#/calendar' }} />}
      <div className={'toast ' + (toastText ? 'on' : '')} role="status">{toastText}</div>
    </div>
  )
}

function Card({ p, ctx }) {
  const c = clientInfo(p.client)
  const checks = ctx.all.checks.filter((k) => k.status === 'open' && k.posts.includes(p.id)).length
  const comments = ctx.all.comments.filter((k) => k.status === 'open' && k.post === p.id).length
  const meta = p.status === 'scheduled' && metaLinks(p)[0]
  const link = { href: '#/post/' + p.id, draggable: true, onDragStart: (e) => { e.dataTransfer.setData('text/post', p.id); e.dataTransfer.effectAllowed = 'move' }, style: { '--c': c.color } }
  // A story that only reshares a feed post stays a one-line chip.
  if (p.format === '스토리' && p.label === SHARE) return (
    <a className="card mini" {...link} title={[c.name, p.title, p.time, STATUS[p.status]].filter(Boolean).join(', ')}>
      <span className="mt">{p.time && <small>{p.time}</small>} {p.title}</span>
      {checks > 0 && <span className="tag wait">확인 {checks}</span>}
      {comments > 0 && <span className="tag cmt">코멘트 {comments}</span>}
    </a>
  )
  return (
    <a className="card" {...link}>
      {p.images[0] ? <Thumb src={p.images[0]} /> : <span className="noimg" />}
      <span className="t">
        {ctx.client === 'all' && <em>{c.name}</em>}
        <strong>{p.title}</strong>
        <small>{[p.format, p.type].filter(Boolean).join(', ')}</small>
        <span className="tags">
          {meta
            ? <span className="tag s-scheduled go" role="link" tabIndex={0} title="메타 비즈니스 스위트에서 열기" onClick={(e) => { e.preventDefault(); window.open(meta[1], '_blank', 'noopener') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); window.open(meta[1], '_blank', 'noopener') } }}>{STATUS.scheduled} ↗</span>
            : <span className={'tag s-' + p.status}>{STATUS[p.status] || p.status}</span>}
          {p.holiday && <span className="tag hday">홀리데이</span>}
          {p.collab && <span className="tag">공동 게시</span>}
          {checks > 0 && <span className="tag wait">확인 {checks}</span>}
          {comments > 0 && <span className="tag cmt">코멘트 {comments}</span>}
        </span>
      </span>
    </a>
  )
}

function Calendar({ ctx, month: chosen, setMonth, statuses, setStatuses, openUpload }) {
  const { all, actions } = ctx
  const shown = ctx.data.posts.filter((p) => !statuses.length || statuses.includes(p.status))
  const data = { ...ctx.data, posts: shown }
  const [over, setOver] = useState(null)
  const [opened, setOpened] = useState([]) // days showing all their cards
  const today = iso(new Date())
  // Opens on the month of the next post to publish.
  const upcoming = (posts) => posts.find((p) => p.date >= today && p.status !== 'posted') || posts.filter((p) => p.date).at(-1)
  const next = upcoming(ctx.data.posts)
  const month = chosen || day((next?.date || today).slice(0, 7) + '-01')
  const y = month.getFullYear(), m = month.getMonth()
  // Picking a status with nothing in this month goes to the month that has it.
  const toggle = (s) => {
    const pick = statuses.includes(s) ? statuses.filter((x) => x !== s) : [...statuses, s]
    const posts = ctx.data.posts.filter((p) => pick.includes(p.status))
    const to = !posts.some((p) => p.date.startsWith(iso(month).slice(0, 7))) && upcoming(posts)
    setStatuses(pick)
    setMonth(to ? day(to.date.slice(0, 7) + '-01') : month)
  }
  const move = (n) => setMonth(new Date(y, m + n, 1, 12))
  const holidays = [...getCanadianHolidays(y - 1), ...getCanadianHolidays(y), ...getCanadianHolidays(y + 1)]
  const cells = []
  const cur = new Date(y, m, 1, 12); cur.setDate(1 - cur.getDay())
  const last = new Date(y, m + 1, 0, 12)
  while (cur <= last || cells.length % 7) { cells.push(iso(cur)); cur.setDate(cur.getDate() + 1) }
  const drop = async (e, date) => {
    e.preventDefault(); setOver(null)
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
    if (files.length) return openUpload({ files, date })
    const p = all.posts.find((x) => x.id === e.dataTransfer.getData('text/post'))
    if (p && p.date !== date) { await actions.update(p.id, { date }); actions.toast(`${p.title}, ${nice(date)}로 옮겼어요`) }
  }
  const zone = (date) => ({ onDragOver: (e) => { e.preventDefault(); setOver(date) }, onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }, onDrop: (e) => drop(e, date) })
  const loose = data.posts.filter((p) => !p.date)
  const jump = upcoming(data.posts)
  return (
    <>
      <div className="head"><h1>{y}년 {m + 1}월</h1><button onClick={() => move(-1)} aria-label="이전 달">이전</button><button onClick={() => move(1)} aria-label="다음 달">다음</button><button onClick={() => setMonth(day(today.slice(0, 7) + '-01'))}>이번 달</button><span className="sp" /><span className="note hidemob">사진을 날짜 칸에 끌어다 놓으면 바로 올릴 수 있어요</span></div>
      <div className="filter" role="group" aria-label="상태로 골라 보기">
        <button className={statuses.length ? '' : 'on'} aria-pressed={!statuses.length} onClick={() => setStatuses([])}>모든 상태</button>
        {Object.entries(STATUS).map(([s, t]) => <button key={s} className={statuses.includes(s) ? 'on s-' + s : ''} aria-pressed={statuses.includes(s)} onClick={() => toggle(s)}>{t} <small>{ctx.data.posts.filter((p) => p.status === s).length}</small></button>)}
      </div>
      <div className="cal">
        <div className="dow">{[...DOW].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid">
          {cells.map((s) => {
            const d = day(s), off = d.getMonth() !== m, ps = data.posts.filter((p) => p.date === s), ev = data.events.filter((e) => e.date === s), hol = holidays.filter((h) => h.date === s)
            return (
              <div key={s} className={['day', off && 'off', s === today && 'today', (ps.length || ev.length) && 'has', over === s && 'over'].filter(Boolean).join(' ')} {...zone(s)}>
                <div className="dn"><span>{off || d.getDate() === 1 ? `${d.getMonth() + 1}월 ` : ''}{d.getDate()}<i className="mob">일 ({DOW[d.getDay()]})</i></span><button className="plus" onClick={() => openUpload({ date: s })} aria-label={nice(s) + '에 포스트 올리기'}>+</button></div>
                {hol.map((h) => <div key={h.name} className="hol">{h.name}</div>)}
                {ev.map((e) => { const c = clientInfo(e.client); return <div key={e.id} className="ev" style={{ '--c': c.color }}>{ctx.client === 'all' && <em>{c.name}</em>}{e.text}</div> })}
                {(opened.includes(s) ? ps : ps.slice(0, PER_DAY)).map((p) => <Card key={p.id} p={p} ctx={ctx} />)}
                {ps.length > PER_DAY && <button className="more" aria-expanded={opened.includes(s)} onClick={() => setOpened((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))}>{opened.includes(s) ? '접기' : `+${ps.length - PER_DAY}개 더보기`}</button>}
              </div>
            )
          })}
        </div>
      </div>
      {!data.posts.some((p) => p.date.startsWith(iso(month).slice(0, 7))) && <p className="note" style={{ marginTop: 12 }}>이 달에는 {statuses.length ? `${statuses.map((s) => STATUS[s]).join(', ')} 포스트가` : '아직 포스트가'} 없어요. {jump && <button onClick={() => setMonth(day(jump.date.slice(0, 7) + '-01'))}>{day(jump.date).getMonth() + 1}월로 가기</button>}</p>}
      {loose.length > 0 && <div className="tray" {...zone('')}><span>날짜 없음</span>{loose.map((p) => <Card key={p.id} p={p} ctx={ctx} />)}</div>}
    </>
  )
}

function Feed({ ctx, inFeed }) {
  const groups = [...new Set(ctx.data.posts.map((p) => p.client))].filter(inFeed).map((id) => ({ c: clientInfo(id), posts: ctx.data.posts.filter((p) => p.client === id && p.date && p.format !== '스토리').reverse() })).filter((g) => g.posts.length)
  return (
    <>
      <div className="head"><h1>피드 미리보기</h1><span className="note">맨 위 왼쪽이 가장 나중에 올라가는 포스트예요. 스토리는 빠져 있어요.</span></div>
      {!groups.length && <p className="note">{ctx.data.posts.length && ctx.client !== 'all' && !inFeed(ctx.client) ? <>홀리데이 포스트만 있어서 피드에는 나오지 않아요. <a className="link" href="#/holiday">홀리데이에서 보기</a></> : '날짜가 있는 포스트가 아직 없어요.'}</p>}
      <div className="phones">{groups.map(({ c, posts }) => (
        <div key={c.id} className="phone"><p>{c.instagram || c.name}</p><div className="grid3">{posts.map((p) => <a key={p.id} href={'#/post/' + p.id} aria-label={p.title}>{p.images[0] ? <Thumb src={p.images[0]} w={384} /> : <em>{p.title}</em>}<span>{day(p.date).getMonth() + 1}/{day(p.date).getDate()}</span></a>)}</div></div>
      ))}</div>
    </>
  )
}

// Holiday posts of every client side by side, with the full captions.
function Holiday({ ctx }) {
  const posts = ctx.data.posts.filter((p) => p.holiday)
  const dates = [...new Set(posts.map((p) => p.date))].sort().reverse()
  const copy = async (p) => { try { await navigator.clipboard.writeText(p.caption); ctx.actions.toast('문구를 복사했어요') } catch { ctx.actions.toast('복사하지 못했어요') } }
  return (
    <>
      <div className="head"><h1>홀리데이</h1><span className="note">포스트를 열고 홀리데이를 체크하면 여기에 모여요.</span></div>
      {!posts.length && <p className="note">홀리데이 포스트가 아직 없어요.</p>}
      {dates.map((d) => (
        <div key={d} className="group">
          <div className="ghead"><h3>{d ? `${d.slice(0, 4)}년 ` : ''}{nice(d)}, {posts.filter((p) => p.date === d).length}개</h3></div>
          <div className="hposts">{posts.filter((p) => p.date === d).map((p) => {
            const c = clientInfo(p.client)
            return (
              <article key={p.id}>
                <a href={'#/post/' + p.id} aria-label={`${c.name}, ${p.title}`}>{p.images[0] ? <Thumb src={p.images[0]} w={384} /> : <span className="noimg" />}</a>
                <div>
                  <div className="cname"><i style={{ background: c.color }} />{c.name}</div>
                  <div className="tags"><span className={'tag s-' + p.status}>{STATUS[p.status] || p.status}</span>{p.time && <span className="tag">{c.zone || '밴쿠버'} {p.time}</span>}</div>
                  <p>{p.caption || '문구가 아직 없어요.'}</p>
                  <div className="act">{p.caption && <button onClick={() => copy(p)}>문구 복사</button>}<a className="btn" href={'#/post/' + p.id}>포스트 열기</a>{metaLinks(p).map(([t, u]) => <a key={t} className="btn" href={u} target="_blank" rel="noopener noreferrer">{t} ↗</a>)}</div>
                </div>
              </article>
            )
          })}</div>
        </div>
      ))}
    </>
  )
}

const greet = (who) => (who === '사장님' ? '안녕하세요 대표님!' : who.endsWith('님') ? `안녕하세요 ${who}!` : '안녕하세요!')

function Checks({ ctx }) {
  const { data, actions } = ctx
  const open = data.checks.filter((c) => c.status === 'open'), done = data.checks.filter((c) => c.status === 'done')
  const clients = [...new Set(open.map((c) => c.client))].map(clientInfo).sort((a, b) => a.name.localeCompare(b.name))
  const copy = async (who, list) => {
    const q = list.filter((c) => !c.answer)
    if (!q.length) return actions.toast('여쭤볼 내용이 없어요')
    try {
      await navigator.clipboard.writeText(`${greet(who)} 포스트 올리기 전에 확인이 필요한 내용 정리해서 보내드립니다!\n\n${q.map((c) => '- ' + (c.ask || c.title)).join('\n')}\n\n한 번에 다 안 주셔도 되고, 확인되는 것부터 편하게 보내주시면 바로 반영하겠습니다! 감사합니다!`)
      actions.toast(`질문 ${q.length}개를 복사했어요`)
    } catch { actions.toast('복사하지 못했어요') }
  }
  return (
    <>
      <div className="head"><h1>확인할 것</h1><span className="note">{data.checks.length}개 중 {done.length}개 확인했어요</span></div>
      {!data.checks.length && <p className="note">아직 없어요. 포스트를 열면 확인할 것을 추가할 수 있어요.</p>}
      {clients.map((c) => {
        const list = open.filter((k) => k.client === c.id), whos = [...new Set(list.map((k) => k.who))].sort((a, b) => (a === '우리') - (b === '우리'))
        return (
          <div key={c.id} className="cgroup">
            {ctx.client === 'all' && <h2 className="cname"><i style={{ background: c.color }} />{c.name}</h2>}
            {whos.map((who) => {
              const l = list.filter((k) => k.who === who)
              return <div key={who} className="group"><div className="ghead"><h3>{who === '우리' ? '우리가 정할 것' : `${who}께 여쭤볼 것`}</h3>{who !== '우리' && <button onClick={() => copy(who, l)}>질문 복사</button>}</div><section>{l.map((k) => <CheckRow key={k.id} c={k} ctx={ctx} showPosts />)}</section></div>
            })}
          </div>
        )
      })}
      {done.length > 0 && <div className="group"><div className="ghead"><h3>확인 끝</h3></div><section>{done.map((k) => <CheckRow key={k.id} c={k} ctx={ctx} showPosts />)}</section></div>}
    </>
  )
}

function Comments({ ctx }) {
  const { data, actions, me } = ctx
  const [text, setText] = useState('')
  const open = data.comments.filter((c) => c.status === 'open'), done = data.comments.filter((c) => c.status === 'done').reverse()
  const add = async () => { if (!text.trim()) return; await actions.create({ kind: 'comment', client: ctx.client, text: text.trim(), area: 'general', author: me }); setText(''); actions.toast('코멘트를 남겼어요') }
  return (
    <>
      <div className="head"><h1>코멘트</h1><span className="note">포스트를 열고 사진을 누르면 그 자리에 남길 수 있어요.</span></div>
      {ctx.client !== 'all' && <section><h3>{clientInfo(ctx.client).name} 전체에 대한 코멘트</h3><textarea rows="2" value={text} onChange={(e) => setText(e.target.value)} placeholder="모든 포스트에 해당하는 의견을 적어 주세요" /><div className="act"><span className="sp" /><button className="main" onClick={add}>남기기</button></div></section>}
      <div className="group"><div className="ghead"><h3>반영할 코멘트 {open.length || ''}</h3></div><section>{open.length ? open.map((c) => <CommentRow key={c.id} c={c} ctx={ctx} />) : <p className="note">아직 없어요.</p>}</section></div>
      {done.length > 0 && <div className="group"><div className="ghead"><h3>반영된 코멘트 {done.length}</h3></div><section>{done.map((c) => <CommentRow key={c.id} c={c} ctx={ctx} />)}</section></div>}
    </>
  )
}
