import { useEffect, useRef, useState } from 'react'
import { FORMATS, SHARE, STATUS, iso, day, uploadImage } from './util'

const NEW = '__new'
const baseName = (f) => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()

export default function UploadModal({ start, clients, actions, me, close, done }) {
  const [client, setClient] = useState(start.client || '')
  const [newName, setNewName] = useState('')
  const [files, setFiles] = useState([])
  const [split, setSplit] = useState(false)
  const [rows, setRows] = useState({})
  const [one, setOne] = useState({ title: '', caption: '', format: '', link: '', share: false })
  const [date, setDate] = useState(start.date || '')
  const [status, setStatus] = useState('draft')
  const [busy, setBusy] = useState('')
  const [over, setOver] = useState(false)
  const pick = useRef(), box = useRef()

  const add = (list) => {
    const ok = [...list].filter((f) => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    if (ok.length < list.length) actions.toast('사진 파일만 올릴 수 있어요')
    setFiles((cur) => [...cur, ...ok.map((file) => ({ key: Math.random().toString(36).slice(2), file, url: URL.createObjectURL(file) }))])
  }
  useEffect(() => { if (start.files) add(start.files) }, []) // eslint-disable-line
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape' && !busy) close() }
    const paste = (e) => { if (e.clipboardData.files.length) add(e.clipboardData.files) }
    window.addEventListener('keydown', esc); window.addEventListener('paste', paste)
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('paste', paste) }
  }, [busy]) // eslint-disable-line
  useEffect(() => { box.current?.focus() }, [])

  const shift = (i, n) => setFiles((l) => { const c = [...l]; const [x] = c.splice(i, 1); c.splice(i + n, 0, x); return c })
  const rowOf = (f, i) => {
    let d = date
    if (d && i) { const t = day(d); t.setDate(t.getDate() + i * 2); d = iso(t) }
    return { title: baseName(f.file), date: d, ...rows[f.key] }
  }
  const setRow = (k, v) => setRows((r) => ({ ...r, [k]: { ...r[k], ...v } }))
  const target = client === NEW ? newName.trim() : client
  const ready = target && (files.length || one.title.trim())

  const save = async () => {
    setBusy('올리는 중...')
    try {
      const refs = []
      for (const [i, f] of files.entries()) { setBusy(`사진 ${i + 1}/${files.length} 올리는 중...`); refs.push(f.ref || (f.ref = await uploadImage(f.file, target))) }
      setBusy('저장하는 중...')
      const common = { kind: 'post', client: target, status, createdBy: me }
      if (split && files.length > 1) {
        for (const [i, f] of files.entries()) {
          if (f.saved) continue
          const r = rowOf(f, i)
          await actions.create({ ...common, title: r.title || '제목 없음', date: r.date, format: '사진', images: [refs[i]] })
          f.saved = true
        }
        actions.toast(`포스트 ${files.length}개를 올렸어요`)
        done(target, rowOf(files[0], 0).date)
      } else {
        await actions.create({ ...common, title: one.title.trim() || (files[0] && baseName(files[0].file)) || '제목 없음', date, format: one.format || (files.length > 1 ? '여러 장' : '사진'), label: one.format === '스토리' && one.share ? SHARE : '', caption: one.caption, link: one.link.trim(), images: refs })
        actions.toast('포스트를 올렸어요')
        done(target, date)
      }
    } catch (e) { actions.toast(e.message) } finally { setBusy('') }
  }

  return (
    <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && !busy && !files.length && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="포스트 올리기" ref={box} tabIndex={-1}>
        <div className="mhead"><h2>포스트 올리기</h2><button onClick={close} disabled={!!busy}>닫기</button></div>
        <div className={'dropzone ' + (over ? 'over' : '')} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }}>
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          <span>사진을 여기에 끌어다 놓거나</span><button onClick={() => pick.current.click()}>사진 고르기</button>
        </div>
        {files.length > 1 && (
          <div className="seg" role="group" aria-label="올리는 방식"><button className={split ? '' : 'on'} onClick={() => setSplit(false)}>한 포스트에 여러 장</button><button className={split ? 'on' : ''} onClick={() => setSplit(true)}>사진마다 포스트 하나씩</button></div>
        )}
        {files.length > 0 && !(split && files.length > 1) && (
          <div className="shots">{files.map((f, i) => (
            <div key={f.key}><img src={f.url} alt={f.file.name} /><div>{i > 0 ? <button className="text" onClick={() => shift(i, -1)} aria-label={`${i + 1}번째 사진 앞으로`}>앞으로</button> : <span />}<button className="text" onClick={() => setFiles((l) => l.filter((x) => x !== f))} aria-label={`${i + 1}번째 사진 빼기`}>빼기</button></div></div>
          ))}</div>
        )}
        <div className="fields">
          <label>클라이언트<select value={client} onChange={(e) => setClient(e.target.value)}><option value="">선택해 주세요</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value={NEW}>목록에 없는 클라이언트</option></select></label>
          {client === NEW && <label>클라이언트 이름<input value={newName} onChange={(e) => setNewName(e.target.value)} /></label>}
          <label>{split && files.length > 1 ? '첫 포스트 날짜 (이틀 간격)' : '날짜'}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>상태<select value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(STATUS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          {!(split && files.length > 1) && <label>형식<select value={one.format || (files.length > 1 ? '여러 장' : '사진')} onChange={(e) => setOne({ ...one, format: e.target.value })}>{FORMATS.map((f) => <option key={f}>{f}</option>)}</select></label>}
        </div>
        {one.format === '스토리' && !(split && files.length > 1) && <label className="ck collab"><input type="checkbox" checked={one.share} onChange={(e) => setOne({ ...one, share: e.target.checked })} /><span>피드 공유 (캘린더에 작게 보여요)</span></label>}
        {split && files.length > 1 ? (
          <div className="rows">{files.map((f, i) => { const r = rowOf(f, i); return <div key={f.key}><img src={f.url} alt="" /><input value={r.title} onChange={(e) => setRow(f.key, { title: e.target.value })} aria-label={`${i + 1}번째 제목`} /><input type="date" value={r.date} onChange={(e) => setRow(f.key, { date: e.target.value })} aria-label={`${i + 1}번째 날짜`} /><button className="text" onClick={() => setFiles((l) => l.filter((x) => x !== f))}>빼기</button></div> })}</div>
        ) : (
          <div className="fields one">
            <label>제목<input value={one.title} onChange={(e) => setOne({ ...one, title: e.target.value })} placeholder={files[0] ? baseName(files[0].file) : ''} /></label>
            <label>게시글 문구<textarea rows="4" value={one.caption} onChange={(e) => setOne({ ...one, caption: e.target.value })} /></label>
            <label>Canva 링크<input type="url" value={one.link} onChange={(e) => setOne({ ...one, link: e.target.value })} placeholder="없으면 비워 두세요" /></label>
          </div>
        )}
        <div className="act mfoot"><span className="note">{busy || (!target ? '클라이언트를 골라 주세요' : !ready ? '사진을 넣거나 제목을 적어 주세요' : '')}</span><span className="sp" /><button className="main" disabled={!ready || !!busy} onClick={save}>올리기</button></div>
      </div>
    </div>
  )
}
