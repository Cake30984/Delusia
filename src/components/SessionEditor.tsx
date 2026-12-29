import { useState } from 'react'
import { canReviseKickoff, currentScene, hasStartPreset, startPresetPatch, storeActions, useStore } from '../store'
import { modelRefLabel } from '../lib/providers'
import { appConfirm } from '../lib/dialogs'
import { SCENE_GOAL_CHARS } from '../lib/tokens'
import type { Session } from '../types'
import ModelPicker from './ModelPicker'
import EntityAvatar from './EntityAvatar'
import CassetteEditor from './CassetteEditor'
import NumberInput from './NumberInput'
import ModalShell from './ModalShell'
import KickoffTalk from './KickoffTalk'
import { Icon, type IconName } from './icons'

type PickerTarget = 'main' | 'review' | 'choices'
/** FB8-E3: 「基本＝誰と・どの世界で」「物語＝どう始まるか」「進行」「AIと出力」の4タブ。
 * 起案した下書きで、まだ書き始めていない間だけ、先頭に「下書き」（AI と相談して直す）が付く */
type Tab = 'draft' | 'basic' | 'story' | 'progress' | 'ai'

interface Props {
  session: Session
  /**
   * 冒頭に出す案内（P4。起案の下書きであること・起案が失敗した理由の表示に使う）。
   * 通常の「セッション設定」では出さない＝何も渡さなければ今までどおり。
   */
  notice?: string
  onClose: () => void
}

export default function SessionEditor({ session, notice, onClose }: Props) {
  const characters = useStore((st) => st.characters)
  const worlds = useStore((st) => st.worlds)
  const providers = useStore((st) => st.providers)
  const { updateSession, setView } = storeActions()
  const [d, setD] = useState<Session>(session)
  const [tab, setTab] = useState<Tab>(() => (canReviseKickoff(session, useStore.getState()) ? 'draft' : 'basic'))
  /** AI が下書きを直している最中。返ってきた内容で上書きするので、その間はほかの欄を触らせない */
  const [talking, setTalking] = useState(false)
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null)
  const [showCardModal, setShowCardModal] = useState(false)
  const [dirty, setDirty] = useState(false)
  const canTalk = useStore((st) => canReviseKickoff(d, st))
  const shownTab: Tab = tab === 'draft' && !canTalk && !talking ? 'basic' : tab
  const patch = (p: Partial<Session>) => {
    setD((s) => ({ ...s, ...p }))
    setDirty(true)
  }

  const toggleCharacter = (id: string) => {
    const on = d.characterIds.includes(id)
    patch({
      characterIds: on ? d.characterIds.filter((c) => c !== id) : [...d.characterIds, id],
      // 中心人物は参加キャラの1人（F3）。外したら中心も外れる／最初の1人は自動で中心にする
      focusCharacterId: on
        ? d.focusCharacterId === id
          ? ''
          : d.focusCharacterId
        : d.focusCharacterId || id,
    })
  }


  const save = () => {
    // モーダルを開いている間にバックグラウンドでシーンが進行している場合に備え、
    // scenes は編集開始時のスナップショット(d.scenes)ではなく最新のライブ状態を起点にする
    // （そうしないと保存時に新しく出来たシーンや他の変更が巻き戻ってしまう）。
    const live = useStore.getState().sessions.find((x) => x.id === session.id)
    const liveScenes = live?.scenes ?? d.scenes
    // 現在シーンの時刻ラベルだけ追従させる（顔ぶれはセッション側で持つ＝CS1）
    const cur = live ? currentScene(live) : currentScene(d)
    const label = d.state.now.trim() || undefined
    const scenes =
      cur && label
        ? liveScenes.map((sc) => (sc.id === cur.id ? { ...sc, timeLabel: label } : sc))
        : liveScenes
    updateSession(session.id, {
      title: d.title,
      characterIds: d.characterIds,
      worldId: d.worldId,
      focusCharacterId: d.focusCharacterId,
      authorNote: d.authorNote,
      story: d.story,
      scenes,
      state: d.state,
      narrativeStyle: d.narrativeStyle,
      reviewSplit: d.reviewSplit,
      // 本編モデル。**裏方2つだけ書いて本編を落とすと、変更が保存されず元に戻る**
      model: d.model,
      reviewModel: d.reviewModel,
      choicesModel: d.choicesModel,
      newCharacterPolicy: d.newCharacterPolicy,
      sceneGoalChars: d.sceneGoalChars,
      temperature: d.temperature,
      maxTokens: d.maxTokens,
    })
    onClose()
  }

  return (
    <>
    <ModalShell
      title="物語の設定"
      onClose={onClose}
      dirty={dirty || talking}
      discardMessage={talking ? 'AI が下書きを直しています。止めて閉じますか？' : undefined}
      wide
      scrollableBody
      bodyClassName="session-editor-body"
      footer={
        <>
          <button className="btn" disabled={talking} onClick={() => setShowCardModal(true)} title="この設定を種にゲームカセットを作る">
            <Icon name="library-big" size={14} /> カセットにする…
          </button>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn primary" onClick={save} disabled={talking}>
            保存
          </button>
        </>
      }
    >
          {/* FB2-C案: 左セクションナビ＋右パネル（WorldEditor と同じ操作感） */}
          <div className="se-navlayout">
            <nav className="se-nav">
              {(
                [
                  ...(canTalk || talking ? [{ key: 'draft', label: '下書き', icon: 'pencil' }] : []),
                  { key: 'basic', label: '基本', icon: 'settings' },
                  ...(d.mode === 'story' ? [{ key: 'story', label: '物語', icon: 'book-open' }] : []),
                  { key: 'progress', label: '進行', icon: 'hourglass' },
                  { key: 'ai', label: 'AIと出力', icon: 'layers' },
                ] as { key: Tab; label: string; icon: IconName }[]
              ).map(({ key, label, icon }) => (
                <button
                  key={key}
                  className={'se-nav-btn' + (shownTab === key ? ' on' : '')}
                  disabled={talking && key !== 'draft'}
                  onClick={() => setTab(key)}
                >
                  <Icon name={icon} size={16} />
                  {label}
                </button>
              ))}
            </nav>
            <div className="se-panel">

          {/* 起案の下書き案内（P4）。CharacterEditor の draftNotice と同じ見せ方。
              **`modal-body` は flex 行なので、ここ（右パネルの中）へ置く**——
              `se-navlayout` の手前に出すと横並びの1項目になって設定欄が押し出される */}
          {notice && (
            <p style={{ fontSize: 12, color: 'var(--sub)', marginTop: 0, marginBottom: 12 }}>
              {notice}
            </p>
          )}

          {/* 相談の記録を残すため、ほかのタブを見ている間も外さない */}
          {(canTalk || talking) && (
            <div hidden={shownTab !== 'draft'}>
              <KickoffTalk
                draft={d}
                onRunning={setTalking}
                onApplied={(p) => {
                  // 直した結果は store へ書き済み＝編集中の値を追いつかせるだけ（未保存の扱いにしない）
                  setD((s) => ({ ...s, ...p }))
                  setDirty(false)
                }}
              />
            </div>
          )}

          {shownTab === 'basic' && (
            <>
              <div className="field">
                <label>タイトル</label>
                <input value={d.title} onChange={(e) => patch({ title: e.target.value })} />
              </div>

              {/* 登場キャラクター（複数） */}
              <div className="field">
                <label>
                  登場キャラクター {d.mode === 'roleplay' ? '（複数選択でグループ会話）' : ''}
                </label>
                {characters.length === 0 ? (
                  <p className="inline-empty">
                    キャラクターがありません。
                    <button className="link" onClick={() => { onClose(); setView('characters') }}>
                      キャラクターと世界観で作る
                    </button>
                  </p>
                ) : (
                  <>
                    <div className="pick-grid">
                      {characters.map((c) => (
                        <button
                          key={c.id}
                          className={'pick-chip' + (d.characterIds.includes(c.id) ? ' on' : '')}
                          onClick={() => toggleCharacter(c.id)}
                        >
                          <EntityAvatar className="dot-avatar" avatar={c.avatar} name={c.name || '無名'} />
                          {c.name || '無名'}
                        </button>
                      ))}
                    </div>
                    {d.characterIds.length > 0 && d.narrativeStyle === 'chat' && (
                      <div className="desc" style={{ marginTop: 8 }}>
                        キャラクターごとのモデルの一括設定は「AIと出力」タブから行えます。
                      </div>
                    )}

                  </>
                )}
              </div>

              {/* 世界観 */}
              <div className="field">
                <label>世界観</label>
                <select
                  value={d.worldId ?? ''}
                  onChange={(e) => {
                    const worldId = e.target.value || null
                    const world = worlds.find((w) => w.id === worldId)
                    // 世界を選んだら開始テンプレートを空欄の項目のみへコピー（入力済みは壊さない。W1）
                    patch({ worldId, ...(world ? startPresetPatch(d, world, false) : {}) })
                  }}
                >
                  <option value="">なし</option>
                  {worlds.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name || '無名の世界'}
                    </option>
                  ))}
                </select>
                {(() => {
                  const world = worlds.find((w) => w.id === d.worldId)
                  if (!world || !hasStartPreset(world)) return null
                  return (
                    <div className="desc" style={{ marginTop: 6 }}>
                      <button
                        className="link"
                        onClick={async () => {
                          if (
                            !(await appConfirm(
                              'この世界の開始テンプレートで、ジャンル・あらすじ・導入・最初の方向付け・固定メモ・タイムラインを上書きしますか？（テンプレートに値がある項目のみ）',
                            ))
                          )
                            return
                          patch(startPresetPatch(d, world, true))
                        }}
                      >
                        開始テンプレートを読み込む（入力済みの項目も上書き）
                      </button>
                    </div>
                  )
                })()}
              </div>

              {/* 中心人物（F3。物語モードでは視点、ロールプレイでは演じる人物） */}
              <div className="field">
                <label>中心人物</label>
                <div className="desc">
                  {d.mode === 'roleplay'
                    ? 'あなたが演じる人物です。AI はこの人物のセリフ・行動を書きません。'
                    : '物語がこの人物を中心に描かれます。関係性もこの人物への向きで記録されます。'}
                </div>
                <select
                  value={d.focusCharacterId}
                  onChange={(e) => patch({ focusCharacterId: e.target.value })}
                >
                  <option value="">未選択</option>
                  {d.characterIds.map((id) => {
                    const c = characters.find((x) => x.id === id)
                    return (
                      <option key={id} value={id}>
                        {c?.name || '無名'}
                      </option>
                    )
                  })}
                </select>
                {!d.focusCharacterId && (
                  <div className="desc warn">
                    中心人物を選ぶまで物語を開始できません。登場キャラクターから1人選んでください。
                  </div>
                )}
              </div>

              {/* 固定メモ（ロールプレイでは基本タブに置く。物語モードは「物語」タブ側） */}
              {d.mode === 'roleplay' && (
                <div className="field">
                  <label>固定メモ（常に踏まえる重要事項・任意）</label>
                  <div className="desc">
                    毎回「常に踏まえる重要事項」として AI に渡されます。文体・禁則などの指示向きです。
                    毎ターン送り直されるので短く保ってください。「頼まれても簡単には引き受けない人物」のような
                    人物の芯は、ここよりキャラクターの人格欄に書く方がよく効きます。
                    「人の出入りが多い場所」のような登場の作法もここに書けます（誰がその場に居るかは
                    章の状況メモが持つので、ここには世界ぜんたいの傾向だけを書きます）。
                  </div>
                  <textarea
                    rows={2}
                    value={d.authorNote}
                    placeholder="例: 残酷描写は避ける。主人公の心情を勝手に確定しない。"
                    onChange={(e) => patch({ authorNote: e.target.value })}
                  />
                </div>
              )}
            </>
          )}

          {/* 物語タブ（FB8-E3: 物語モード固有＝どう始まり・何を守るか） */}
          {shownTab === 'story' && d.mode === 'story' && (
            <>
                  <div className="field">
                    <label>ジャンル・トーン</label>
                    <div className="desc">
                      作風・温度感を一言で。毎回「物語設定」として AI に渡されます。
                    </div>
                    <input
                      value={d.story.genre}
                      placeholder="例: 切なく静かなダークファンタジー"
                      onChange={(e) => patch({ story: { ...d.story, genre: e.target.value } })}
                    />
                  </div>
                  <div className="field">
                    <label>あらすじ・前提</label>
                    <div className="desc">
                      物語が始まる時点の状況と経緯。最初の章の前に、読者には見えない前置きとして置かれ、話が進むと要約へ引き継がれます。ずっと効かせたい設定は世界観素材へ、絶対に守らせたい指示は固定メモへ。
                    </div>
                    <textarea
                      rows={3}
                      value={d.story.premise}
                      placeholder="例: 滅びかけた王国。記憶を失った剣士が..."
                      onChange={(e) => patch({ story: { ...d.story, premise: e.target.value } })}
                    />
                  </div>
                  <div className="field">
                    <label>最初の方向付け（非表示・任意）</label>
                    <div className="desc">
                      最初の章の間だけ AI に渡される非表示の指示です。本文には出ません。
                      序盤の展開・出会わせ方など立ち上がりの方向付けに（2章目からは効かなくなります）。
                    </div>
                    <textarea
                      rows={3}
                      value={d.story.initialDirective ?? ''}
                      placeholder="例: 最初の章では謎の少女と出会わせ、事件の予兆だけを見せる。正体はまだ明かさない。"
                      onChange={(e) => patch({ story: { ...d.story, initialDirective: e.target.value } })}
                    />
                  </div>
                  <div className="field">
                    <label>導入（最初の章・任意）</label>
                    <div className="desc">
                      物語の書き出しをこちらで用意します。入力すると「物語をはじめる」で AI に生成させず、
                      この文章がそのまま最初の本文として表示されます（開始の1回きり。空なら従来どおり AI が導入を生成）。
                    </div>
                    <input
                      value={d.story.openingTitle}
                      placeholder="導入の章の見出し（例: 前夜の凶報）"
                      style={{ marginBottom: 6 }}
                      onChange={(e) => patch({ story: { ...d.story, openingTitle: e.target.value } })}
                    />
                    <textarea
                      rows={4}
                      value={d.story.opening}
                      placeholder="例: 城が焼け落ちた前夜のことだった。あなたは血の匂いの残る廊下で目を覚ます——"
                      onChange={(e) => patch({ story: { ...d.story, opening: e.target.value } })}
                    />
                  </div>

              <div className="field">
                <label>固定メモ（常に踏まえる重要事項・任意）</label>
                <div className="desc">
                  毎回「常に踏まえる重要事項」として AI に渡されます。文体・禁則などの指示向きです。
                  毎ターン送り直されるので短く保ってください。「頼まれても簡単には引き受けない人物」のような
                  人物の芯は、ここよりキャラクターの人格欄に書く方がよく効きます。
                  「人の出入りが多い場所」のような登場の作法もここに書けます（誰がその場に居るかは
                  章の状況メモが持つので、ここには世界ぜんたいの傾向だけを書きます）。
                </div>
                <textarea
                  rows={2}
                  value={d.authorNote}
                  placeholder="例: 残酷描写は避ける。主人公の心情を勝手に確定しない。"
                  onChange={(e) => patch({ authorNote: e.target.value })}
                />
              </div>
            </>
          )}

          {shownTab === 'progress' && (
            <>
              {/* 現在時刻（§2.1。自由文字列＝コードは解釈しない） */}
              <div className="field">
                <label>現在の時点</label>
                <div className="desc">
                  物語のいまがいつか。書き方は自由です（「8月31日 朝」「6月半ば」「翌年の春」）。
                  以後は章を閉じるたびに AI が本文から読み取って更新します。
                </div>
                <input
                  value={d.state.now}
                  placeholder="例: 4月7日 朝"
                  onChange={(e) => patch({ state: { ...d.state, now: e.target.value } })}
                />
              </div>

              {/* 章の長さ（決定記録 §23）。超えると次の一手に「自動でまとめる」が出る＝そこで外せる */}
              <div className="field">
                <label>章の長さ</label>
                <div className="desc">
                  決めた文字数を章の本文が超えると、書き手に「この章をまとめて区切りをつける」よう自動で伝えます。
                  伝えている間は入力欄の上に「自動でまとめる」と出るので、まだ続けたいときはそこで外せます。
                </div>
                <div className="seg">
                  <button
                    className={d.sceneGoalChars ? '' : 'on'}
                    onClick={() => patch({ sceneGoalChars: undefined })}
                  >
                    決めない
                  </button>
                  <button
                    className={d.sceneGoalChars ? 'on' : ''}
                    onClick={() => patch({ sceneGoalChars: d.sceneGoalChars ?? SCENE_GOAL_CHARS.initial })}
                  >
                    自動でまとめる
                  </button>
                </div>
                {!!d.sceneGoalChars && (
                  <div className="goal-chars">
                    <NumberInput
                      value={d.sceneGoalChars}
                      onChange={(v) => patch({ sceneGoalChars: v })}
                      min={SCENE_GOAL_CHARS.min}
                      max={SCENE_GOAL_CHARS.max}
                      step={SCENE_GOAL_CHARS.step}
                      integer
                      aria-label="1章の文字数"
                    />
                    <span>字を超えたら、まとめに向かう</span>
                  </div>
                )}
              </div>

              {/* 新しい登場人物の登場ポリシー（発見キャラ・FB7-E） */}
              <div className="field">
                <label>新しい登場人物</label>
                <div className="desc">
                  登場キャラクターに登録していない人物を AI が新しく出してよいかを指示します。
                  出てきた人物は本文の話者に付く印から、あるいは章を閉じるときの提案から、
                  キャラクターとして登録できます。
                </div>
                <div className="seg">
                  {(
                    [
                      { key: 'allow', label: '出してよい' },
                      { key: 'avoid', label: '出さない' },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.key}
                      className={(d.newCharacterPolicy ?? 'allow') === o.key ? 'on' : ''}
                      onClick={() => patch({ newCharacterPolicy: o.key })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {shownTab === 'ai' && (
            <>
              {/* 本編モデル（FB8-E3: メニューの「モデル:」項目から設定画面へ一本化） */}
              <div className="field">
                <label>本編モデル</label>
                <div className="desc">
                  物語本文の生成に使うモデル。未設定なら「設定・データ管理」の既定モデルを使います。
                </div>
                <div className="model-chip-row">
                  <button className="model-chip grow" onClick={() => setPickerTarget('main')}>
                    {d.model ? modelRefLabel(d.model, providers) || d.model : '既定モデルを使用'}
                  </button>
                  {d.model && (
                    <button className="btn" onClick={() => patch({ model: '' })}>
                      クリア
                    </button>
                  )}
                </div>
              </div>

              {/* 裏方用モデル（役割別） */}
              <div className="field">
                <label>裏方用モデル（役割別）</label>
                <div className="desc">
                  安価/高速なモデルを役割ごとに指定するとコスト削減。未指定なら本編モデルを使います。
                </div>
                <div className="row2" style={{ marginTop: 4 }}>
                  <div>
                    <div className="sub-label" style={{ marginBottom: 5 }}>章を閉じるとき（章のまとめ・次の候補）</div>
                    <div className="model-chip-row">
                      {/* 生の参照（`providerId::model`）ではなくラベルで出す。
                          カスタム接続先の providerId は UUID なので、そのまま出すと桁外れに長くなる */}
                      <button className="model-chip grow" onClick={() => setPickerTarget('review')}>
                        {d.reviewModel ? modelRefLabel(d.reviewModel, providers) || d.reviewModel : '本編と同じ'}
                      </button>
                      {d.reviewModel && (
                        <button className="btn" onClick={() => patch({ reviewModel: '' })}>
                          クリア
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="sub-label" style={{ marginBottom: 5 }}>選択肢用（行動候補の生成）</div>
                    <div className="model-chip-row">
                      <button className="model-chip grow" onClick={() => setPickerTarget('choices')}>
                        {d.choicesModel ? modelRefLabel(d.choicesModel, providers) || d.choicesModel : '本編と同じ'}
                      </button>
                      {d.choicesModel && (
                        <button className="btn" onClick={() => patch({ choicesModel: '' })}>
                          クリア
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="row2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>創造性 (temperature)</label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.1}
                      value={d.temperature}
                      onChange={(e) => patch({ temperature: Number(e.target.value) })}
                    />
                    <span className="val">{d.temperature.toFixed(1)}</span>
                  </div>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>最大トークン</label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={256}
                      max={32768}
                      step={256}
                      value={d.maxTokens}
                      onChange={(e) => patch({ maxTokens: Number(e.target.value) })}
                    />
                    <span className="val">{d.maxTokens.toLocaleString()}</span>
                  </div>
                  <div className="desc">
                    出力の打ち切り上限。モデルは書き終われば自然に止まるため、大きめに設定しても無駄な出力やコスト増にはならない（途中切れ防止には余裕を推奨）
                  </div>
                </div>
              </div>

              {/* 文体スタイル */}
              <div className="field">
                <label>文体スタイル</label>
                <div className="desc">
                  小説形式＝地の文と「」セリフを混ぜた文章。会話劇＝キャラクターごとの発言（吹き出し）。
                </div>
                <div className="seg">
                  {(['novel', 'chat'] as const).map((m) => (
                    <button
                      key={m}
                      className={d.narrativeStyle === m ? 'on' : ''}
                      onClick={() => patch({ narrativeStyle: m })}
                    >
                      {m === 'novel' ? '小説形式' : '会話劇'}
                    </button>
                  ))}
                </div>
              </div>

              {/* レビューの分割並列（PC-A A-2。undefined=ON） */}
              <div className="field">
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={d.reviewSplit !== false}
                    onChange={(e) => patch({ reviewSplit: e.target.checked })}
                  />
                  レビューを2本に分けて並列実行する
                </label>
                <div className="desc">
                  待ち時間が約半分になります。入力コストは約2倍になります。
                </div>
              </div>
            </>
          )}
            </div>
          </div>
    </ModalShell>
      {showCardModal && <CassetteEditor seedSession={session} onClose={() => setShowCardModal(false)} />}
      {pickerTarget === 'main' && (
        <ModelPicker
          current={d.model}
          onPick={(ref) => patch({ model: ref })}
          onClose={() => setPickerTarget(null)}
        />
      )}
      {pickerTarget === 'review' && (
        <ModelPicker
          current={d.reviewModel}
          onPick={(ref) => patch({ reviewModel: ref })}
          onClose={() => setPickerTarget(null)}
        />
      )}
      {pickerTarget === 'choices' && (
        <ModelPicker
          current={d.choicesModel}
          onPick={(ref) => patch({ choicesModel: ref })}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </>
  )
}
