import { useRef, useState } from 'react'
import { clientInfo } from '../../app/contentClients'
import { CheckRow, CommentRow, Thumb } from './Rows'
import { FORMATS, STATUS, TYPES, api, byDate, imgUrl, isMeta, metaLinks, missing, uploadImage, zip } from './util'

export default function PostDetail({ post: p, slide: wanted, ctx }) {
  const { all, actions, me } = ctx
  const c = clientInfo(p.client)
  const n = p.images.length, slide = Math.min(wanted, n || 1)
  const [pin, setPin] = useState(null)
  const [text, setText] = useState('')
  const [where, setWhere] = useState('post')
  const [check, setCheck] = useState('')
  const [who, setWho] = useState('우리')
  const [photos, setPhotos] = useState(false)
  const [busy, setBusy] = useState('')
  const input = useRef(), file = useRef()

  const siblings = (ctx.client === 'all' ? all.posts : all.posts.filter((x) => x.client === p.client)).slice().sort(byDate)
  const at = siblings.findIndex((x) => x.id === p.id), prev = siblings[at - 1], next = siblings[at + 1]
  const comments = all.comments.filter((x) => x.post === p.id), checks = all.checks.filter((x) => x.posts.includes(p.id))
  const pins = comments.filter((x) => x.x != null), numOf = (x) => pins.indexOf(x) + 1
  const doneLast = (a, b) => (a.status === 'done') - (b.status === 'done')
  const types = [...new Set([...all.posts.filter((x) => x.client === p.client).map((x) => x.type), ...TYPES, p.type])].filter(Boolean)
  const whos = [...new Set(['우리', '사장님', ...all.checks.filter((x) => x.client === p.client).map((x) => x.who)])]
  const miss = missing(p)

  const go = (s) => { setPin(null); setWhere('post'); window.location.replace(`#/post/${p.id}/${s}`) }
  const set = async (k, v) => {
    if (p[k] === v) return
    await actions.update(p.id, { [k]: v })
    const left = checks.filter((x) => x.status === 'open').length + miss.length
    actions.toast(k === 'status' && (v === 'scheduled' || v === 'posted') && left ? `저장했어요. 아직 확인할 것이 ${left}개 남아 있어요.` : '저장했어요')
  }
  const field = (k, label, el) => <label>{label}{el}</label>
  const sel = (k, opts) => <select value={p[k]} onChange={(e) => set(k, e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
  const place = (e) => {
    if (!n || photos) return
    const r = e.currentTarget.getBoundingClientRect()
    setPin({ slide, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); setWhere(String(slide)); input.current?.focus()
  }
  const addComment = async () => {
    if (!text.trim()) return input.current.focus()
    const onSlide = +where
    await actions.create({ kind: 'comment', client: p.client, post: p.id, text: text.trim(), author: me, area: onSlide ? 'slide' : where, slide: onSlide || null, ...(pin && onSlide === pin.slide ? { x: pin.x, y: pin.y } : {}) })
    setText(''); setPin(null); setWhere('post'); actions.toast('코멘트를 남겼어요')
  }
  const addCheck = async () => { if (!check.trim()) return; await actions.create({ kind: 'check', client: p.client, title: check.trim(), ask: check.trim(), who, posts: [p.id] }); setCheck(''); actions.toast('확인할 것에 추가했어요') }
  const addPhotos = async (files) => {
    try {
      const refs = []
      for (const [i, f] of [...files].entries()) { setBusy(`사진 ${i + 1}/${files.length} 올리는 중...`); refs.push(await uploadImage(f, p.client)) }
      // Read the latest list first, so photos added meanwhile by a teammate are kept.
      const fresh = (await api('GET')).items.find((x) => x.id === p.id)?.images || p.images
      const images = [...fresh, ...refs]
      await actions.update(p.id, { images, ...(p.format === '사진' && images.length > 1 ? { format: '여러 장' } : {}) }); actions.toast('사진을 추가했어요')
    } catch (e) { actions.toast(e.message) } finally { setBusy('') }
  }
  const swap = async (i, d) => { const l = [...p.images]; [l[i], l[i + d]] = [l[i + d], l[i]]; await actions.update(p.id, { images: l }) }
  const drop = async (i) => { if (!window.confirm(`${i + 1}번째 사진을 이 포스트에서 뺄까요?`)) return; await actions.update(p.id, { images: p.images.filter((_, j) => j !== i) }) }
  const replace = async (i, f) => { try { setBusy('사진 바꾸는 중...'); const ref = await uploadImage(f, p.client); await actions.update(p.id, { images: p.images.map((x, j) => (j === i ? ref : x)) }); actions.toast('사진을 바꿨어요') } catch (e) { actions.toast(e.message) } finally { setBusy('') } }
  const download = async () => {
    try {
      setBusy('받는 중...')
      const files = await Promise.all(p.images.map(async (r, i) => { const res = await fetch(imgUrl(r)); if (!res.ok) throw new Error('사진을 받지 못했어요'); const ext = (res.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg'; return { name: `${i + 1}.${ext}`, data: new Uint8Array(await res.arrayBuffer()) } }))
      files.push({ name: 'caption.txt', data: new TextEncoder().encode(p.caption || '') })
      const a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = `${p.date || 'post'}-${p.title}.zip`.replace(/[\\/:*?"<>|]/g, ''); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    } catch (e) { actions.toast(e.message) } finally { setBusy('') }
  }

  return (
    <>
      <div className="head"><a className="btn" href="#/calendar">캘린더</a><span className="cname"><i style={{ background: c.color }} />{c.name}</span><span className="sp" />{prev && <a className="btn" href={'#/post/' + prev.id}>이전 포스트</a>}{next && <a className="btn" href={'#/post/' + next.id}>다음 포스트</a>}</div>
      <div className="post">
        <div className="view">
          <div className={'stage ' + (p.format === '스토리' ? 'tall' : '')} onClick={place}>
            {n ? <img src={imgUrl(p.images[slide - 1])} alt={`${p.title} ${slide}번째 장`} draggable="false" /> : <div className="empty">아직 사진이 없어요.</div>}
            {pins.filter((x) => x.slide === slide).map((x) => <button key={x.id} className={'pin ' + x.status} style={{ left: x.x * 100 + '%', top: x.y * 100 + '%' }} title={x.text} onClick={(e) => { e.stopPropagation(); actions.toast(x.text) }}>{numOf(x)}</button>)}
            {pin && pin.slide === slide && <span className="pin new" style={{ left: pin.x * 100 + '%', top: pin.y * 100 + '%' }} />}
          </div>
          {n > 1 && !photos && <div className="strip">{p.images.map((r, i) => <button key={r + i} className={i + 1 === slide ? 'on' : ''} onClick={() => go(i + 1)} aria-label={`${i + 1}번째 장`}><Thumb src={r} /></button>)}</div>}
          {photos && <div className="rows">{p.images.map((r, i) => <div key={r + i}><Thumb src={r} /><span>{i + 1}번째 장</span><span className="sp" />{i > 0 && <button className="text" onClick={() => swap(i, -1)}>앞으로</button>}<label className="text">바꾸기<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && replace(i, e.target.files[0])} /></label><button className="text" onClick={() => drop(i)}>빼기</button></div>)}</div>}
          <div className="act"><span className="hint">{busy || (n ? '고치고 싶은 곳을 누르면 그 자리에 코멘트를 남길 수 있어요.' : '')}</span><span className="sp" />{n > 0 && <button onClick={() => setPhotos(!photos)}>{photos ? '완료' : '사진 정리'}</button>}<button disabled={!!busy} onClick={() => file.current.click()}>사진 추가</button><input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files.length) addPhotos([...e.target.files]); e.target.value = '' }} /></div>
        </div>
        <div>
          <input className="title" key={p.title} defaultValue={p.title} aria-label="제목" onBlur={(e) => e.target.value.trim() && set('title', e.target.value.trim())} />
          <textarea className="gist" key={'g' + p.gist} rows="1" defaultValue={p.gist} aria-label="설명" placeholder="어떤 포스트인지 한 줄 설명" onBlur={(e) => set('gist', e.target.value.trim())} />
          <div className="steps" role="group" aria-label="진행 상태">{Object.entries(STATUS).map(([v, t]) => <button key={v} className={p.status === v ? 'on s-' + v : ''} aria-pressed={p.status === v} onClick={() => set('status', v)}>{t}</button>)}</div>
          {metaLinks(p).length > 0 && <div className="act"><span className="hint">메타 비즈니스 스위트에서 열기</span>{metaLinks(p).map(([t, u]) => <a key={t} className="btn" href={u} target="_blank" rel="noopener noreferrer">{t} ↗</a>)}</div>}
          <div className="meta">
            {field('date', '날짜', <input type="date" value={p.date} onChange={(e) => set('date', e.target.value)} />)}
            {field('time', `시간 (${c.zone || '밴쿠버'})`, <input type="time" value={p.time} onChange={(e) => set('time', e.target.value)} />)}
            {field('type', '종류', sel('type', [['', '선택 안 함'], ...types.map((t) => [t, t])]))}
            {field('format', '형식', sel('format', FORMATS.map((t) => [t, t])))}
          </div>
          <label className="ck collab"><input type="checkbox" checked={!!p.collab} onChange={(e) => set('collab', e.target.checked)} /><span>다른 계정과 공동 게시</span></label>
          <label className="ck collab"><input type="checkbox" checked={!!p.holiday} onChange={(e) => set('holiday', e.target.checked)} /><span>홀리데이</span></label>
          <section>
            <h3>코멘트</h3>
            <textarea ref={input} rows="2" value={text} onChange={(e) => setText(e.target.value)} placeholder="고칠 점을 적어 주세요" />
            <div className="act"><select value={where} onChange={(e) => { setWhere(e.target.value); if (pin && +e.target.value !== pin.slide) setPin(null) }} aria-label="코멘트 위치"><option value="post">포스트 전체</option>{p.images.map((_, i) => <option key={i} value={i + 1}>{i + 1}번째 장</option>)}<option value="caption">게시글 문구</option></select><span className="sp" />{pin && <button onClick={() => setPin(null)}>위치 지우기</button>}<button className="main" onClick={addComment}>남기기</button></div>
            {comments.length > 0 && <div className="list">{comments.slice().sort(doneLast).map((x) => <CommentRow key={x.id} c={x} ctx={ctx} inPost num={x.x != null ? numOf(x) : 0} goto={go} />)}</div>}
          </section>
          <section>
            <div className="ghead"><h3>게시글 문구</h3><button onClick={async () => { try { await navigator.clipboard.writeText(p.caption); actions.toast('문구를 복사했어요') } catch { actions.toast('복사하지 못했어요') } }}>복사</button>{n > 0 && <button disabled={!!busy} onClick={download}>이미지와 문구 받기</button>}</div>
            {miss.length > 0 && <div className="miss">채워야 할 칸이 있어요: {miss.join(', ')}</div>}
            <textarea className="cap" key={'c' + p.caption} defaultValue={p.caption} aria-label="게시글 문구" onBlur={(e) => set('caption', e.target.value)} />
            <label className="lk">Canva 링크 {p.link && <a className="link" href={/^https?:\/\//.test(p.link) ? p.link : 'https://' + p.link} target="_blank" rel="noopener noreferrer">열기</a>}<input key={'l' + p.link} type="url" defaultValue={p.link} placeholder="없으면 비워 두세요" onBlur={(e) => set('link', e.target.value.trim())} /></label>
          </section>
          {p.reel && <section><h3>릴스 촬영안</h3><table><thead><tr><th>시간</th><th>장면</th><th>영상 속 문구</th></tr></thead><tbody>{p.reel.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table>{p.reelNote && <p className="hint">{p.reelNote}</p>}</section>}
          <section>
            <h3>올리기 전에 확인할 것</h3>
            {checks.length ? checks.slice().sort(doneLast).map((x) => <CheckRow key={x.id} c={x} ctx={ctx} />) : <p className="note">없어요.</p>}
            <div className="act"><select value={who} onChange={(e) => setWho(e.target.value)} aria-label="누가 확인하는지">{whos.map((w) => <option key={w}>{w}</option>)}</select><input value={check} onChange={(e) => setCheck(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && addCheck()} placeholder="확인할 내용 추가" aria-label="확인할 내용 추가" /><button onClick={addCheck}>추가</button></div>
          </section>
          {p.links?.some((s) => !isMeta(s)) && <section><h3>파일과 링크</h3>{p.links.filter((s) => /^https?:/.test(s[1]) && !isMeta(s)).map((s) => <a key={s[1]} className="link src" href={s[1]} target="_blank" rel="noopener noreferrer">{s[0]}</a>)}</section>}
          {p.sources?.length > 0 && <section><h3>내용 근거</h3>{p.sources.filter((s) => /^https?:/.test(s[1])).map((s) => <a key={s[1]} className="link src" href={s[1]} target="_blank" rel="noopener noreferrer">{s[0]}</a>)}</section>}
          <button className="text danger" onClick={async () => { if (window.confirm(`"${p.title}" 포스트를 지울까요?`)) { await actions.remove(p.id); window.location.hash = '#/calendar' } }}>이 포스트 지우기</button>
        </div>
      </div>
    </>
  )
}
