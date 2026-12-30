import { useState } from 'react'
import { clientInfo } from '../../app/contentClients'
import { imgUrl } from './util'

// Small version of a stored photo (see api/photo).
export function Thumb({ src, w = 256 }) {
  const full = imgUrl(src)
  return <img src={full.startsWith('/api/photo?') ? `${full}&w=${w}` : full} alt="" loading="lazy" draggable="false" />
}

export function CheckRow({ c, ctx, showPosts }) {
  const { actions, all } = ctx
  const posts = c.posts.map((id) => all.posts.find((p) => p.id === id)).filter(Boolean)
  const total = all.posts.filter((p) => p.client === c.client).length
  return (
    <div className={'row ' + c.status}>
      <label className="ck"><input type="checkbox" checked={c.status === 'done'} onChange={async (e) => { const on = e.target.checked; await actions.update(c.id, { status: on ? 'done' : 'open' }); actions.toast(on ? '확인 끝으로 옮겼어요' : '다시 열었어요') }} /><span>{c.title}</span></label>
      <div className="in">
        {c.why && <p>{c.why}</p>}
        <textarea key={c.answer} rows="1" defaultValue={c.answer} aria-label={c.title + ' 답변'} placeholder="받은 답변을 적어 주세요" onBlur={async (e) => { const v = e.target.value.trim(); if (v !== c.answer) { await actions.update(c.id, { answer: v }); actions.toast('답변을 저장했어요') } }} />
        {showPosts && posts.length > 0 && (posts.length === total && total > 4
          ? <div className="links"><a href="#/feed">포스트 {posts.length}개 전체</a></div>
          : <div className="links">{posts.map((p) => { const s = c.spots?.[p.id]; return <a key={p.id} href={`#/post/${p.id}${s ? '/' + s : ''}`}>{p.images[0] && <Thumb src={p.images[(s || 1) - 1] || p.images[0]} />}{p.title}{s && p.images.length > 1 ? `, ${s}번째 장` : ''}</a> })}</div>)}
      </div>
    </div>
  )
}

export function CommentRow({ c, ctx, inPost, num, goto }) {
  const { actions, all } = ctx
  const [edit, setEdit] = useState(null)
  const p = c.post && all.posts.find((x) => x.id === c.post)
  const img = !inPost && p && p.images[(c.slide || 1) - 1]
  const at = c.area === 'caption' ? '게시글 문구' : c.area === 'general' ? '전체' : c.slide ? `${c.slide}번째 장` : '포스트 전체'
  const save = async () => { if (!edit.trim()) return; await actions.update(c.id, { text: edit.trim() }); setEdit(null) }
  return (
    <div className="row"><div className={'cm ' + c.status}>
      {img && <Thumb src={img} />}
      <div className="b">
        <div className="w">
          {inPost ? (c.slide ? <button className="linkbtn" onClick={() => goto(c.slide)}>{num ? num + '. ' : ''}{at}</button> : at) : <>{clientInfo(c.client).name}, {p ? <a href={`#/post/${p.id}${c.slide ? '/' + c.slide : ''}`}>{p.title}, {at}</a> : at}</>}
          {c.author ? `, ${c.author}` : ''}{c.status === 'done' ? ', 반영됨' : ''}
        </div>
        {edit === null ? <div className="x">{c.text}</div> : <><textarea rows="2" value={edit} autoFocus onChange={(e) => setEdit(e.target.value)} /><div className="act"><button className="main" onClick={save}>저장</button><button onClick={() => setEdit(null)}>취소</button></div></>}
        {c.reply && <div className="reply">{c.reply}</div>}
        {edit === null && <div className="act small"><button className="text" onClick={() => actions.update(c.id, { status: c.status === 'done' ? 'open' : 'done' })}>{c.status === 'done' ? '다시 열기' : '반영됨으로 표시'}</button><button className="text" onClick={() => setEdit(c.text)}>수정</button><button className="text" onClick={() => window.confirm('이 코멘트를 지울까요?') && actions.remove(c.id)}>삭제</button></div>}
      </div>
    </div></div>
  )
}
