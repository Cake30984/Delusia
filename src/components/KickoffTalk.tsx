import { useEffect, useRef, useState } from 'react'
import { storeActions, useStore, type KickoffSnapshot } from '../store'
import type { Session } from '../types'
import { Icon } from './icons'

interface Props {
  /** 設定画面で編集中の値（未保存の手直しも、直す土台にする） */
  draft: Session
  onRunning: (running: boolean) => void
  /** 直した・戻した結果を、編集中の値へ反映する */
  onApplied: (patch: KickoffSnapshot['session']) => void
}

interface Turn {
  request: string
  reply: string
  before: KickoffSnapshot
}

/**
 * 一行から起案した下書きを見て、AI と相談しながら直す（決定記録 §22）。
 * 起案が一度で思いどおりになることはほとんど無いので、書き始める前に言葉で寄せられるようにする。
 * 1つの注文ごとに下書き全体を直し、その場で保存する。「ひとつ前に戻す」はこの画面を閉じるまで。
 */
export default function KickoffTalk({ draft, onRunning, onApplied }: Props) {
  const world = useStore((st) => st.worlds.find((w) => w.id === draft.worldId))
  const characters = useStore((st) => st.characters)
  const { reviseKickoff, restoreKickoff } = storeActions()
  const [text, setText] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [running, setRunning] = useState<string | null>(null)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)

  // 画面を閉じたら止める（閉じた後に下書きが書き換わらないように）
  useEffect(() => () => controller.current?.abort(), [])

  const submit = async () => {
    const request = text.trim()
    if (!request || running) return
    const c = new AbortController()
    controller.current = c
    setError('')
    setText('')
    setRunning(request)
    onRunning(true)
    const res = await reviseKickoff(draft, turns.map((t) => t.request), request, c.signal)
    // 閉じた画面には何も書かない（止めるボタンのときは入力を戻す）
    if (controller.current !== c) return
    controller.current = null
    setRunning(null)
    onRunning(false)
    if (res.before && res.after) {
      const before = res.before
      setTurns((ts) => [...ts, { request, reply: res.reply ?? '', before }])
      onApplied(res.after.session)
    } else {
      setText(request)
      setError(res.error ?? '')
    }
  }

  const undo = () => {
    const last = turns[turns.length - 1]
    if (!last || running) return
    restoreKickoff(draft.id, last.before)
    onApplied(last.before.session)
    setTurns((ts) => ts.slice(0, -1))
    setText(last.request)
    setError('')
  }

  const cast = draft.characterIds.flatMap((id) => characters.find((c) => c.id === id) ?? [])

  return (
    <div className="kt">
      <section className="kt-draft" aria-label="いまの下書き">
        <h3>{world?.name}</h3>
        <p>{world?.description}</p>
        <h3>登場人物</h3>
        <ul>
          {cast.map((c) => (
            <li key={c.id}>
              <strong>{c.name}</strong>
              {c.id === draft.focusCharacterId && <span className="kt-focus">中心人物</span>}
              <p>{c.persona}</p>
              {c.speechStyle && <p className="kt-sub">口調: {c.speechStyle}</p>}
            </li>
          ))}
        </ul>
        <h3>書き出し{draft.story.openingTitle ? `「${draft.story.openingTitle}」` : ''}</h3>
        <p>{draft.story.opening || '（空欄。はじめるときに AI が書きます）'}</p>
      </section>

      <section className="kt-talk" aria-label="AI に伝えて直す">
        {turns.map((t, i) => (
          <div key={i} className="kt-turn">
            <p className="kt-request">{t.request}</p>
            <p>{t.reply}</p>
          </div>
        ))}
        {running ? (
          <div className="kt-turn" role="status">
            <p className="kt-request">{running}</p>
            <p className="kt-running">
              <span className="nm-spinner" aria-hidden="true" /> 下書きを直しています（1〜2分ほど）
              <button className="btn" onClick={() => controller.current?.abort()}>
                <Icon name="square" size={14} /> 止める
              </button>
            </p>
          </div>
        ) : (
          <>
            {error && (
              <p className="desc warn" role="alert">
                {error}
              </p>
            )}
            <label htmlFor="kt-text">思っていたものと違うところを教えてください</label>
            <textarea
              id="kt-text"
              className="new-field"
              rows={3}
              value={text}
              placeholder="例: 主人公をもっと気弱にして、幼なじみとは最近うまくいっていないことにしたい"
              onChange={(e) => setText(e.target.value)}
            />
            <div className="kt-actions">
              <button className="btn primary" disabled={!text.trim()} onClick={() => void submit()}>
                この内容で直す
              </button>
              {turns.length > 0 && (
                <button className="btn" onClick={undo}>
                  ひとつ前に戻す
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
