import { describe, expect, it } from 'vitest'
import {
  AUTO_WRAP_PROMPT,
  autoWrapOf,
  buildMessages,
  buildSystemPrompt,
  choicesMessages,
  CONTINUE_PROMPT,
  DIRECTIVE_HEADER,
  endingContext,
  isMarkerContent,
  isSceneStartContent,
  isStoryText,
  LEGACY_SCENE_START_PROMPT,
  PACE_DETAIL_PROMPT,
  PACE_SKIP_PROMPT,
  PACE_PROMPTS,
  PROSE_RULES,
  NO_RETELLING_RULE,
  premiseLeadText,
  reviewSystem,
  SCENE_START_PROMPT,
  selectRawScenes,
} from '../prompts'
import { RAW_WINDOW_BRIDGE_TOKENS } from '../tokens'
import { makeCharacter, makeLore, makeMessage, makeRefs, makeScene, makeSession, makeSessionState, makeWorld } from './fixtures'

/** n トークン相当の日本語本文（CJK は 1 文字＝約 1 トークン） */
const body = (n: number) => 'あ'.repeat(n)

describe('buildSystemPrompt', () => {
  const world = makeWorld({
    name: '学園',
    description: '海辺の町の高校。',
    entries: [
      makeLore({ id: 'a', alwaysOn: true, content: '町には古い灯台がある。' }),
      makeLore({ id: 'k', keys: ['旧校舎'], content: '旧校舎は封鎖されている。' }),
    ],
  })
  const focus = makeCharacter({ id: 'c1', name: '美咲', persona: '物静か' })
  const session = makeSession({
    worldId: 'w1',
    characterIds: ['c1'],
    focusCharacterId: 'c1',
    authorNote: '雨の描写を多めに',
    messages: [makeMessage({ content: '二人は旧校舎へ向かった。' })],
  })
  const refs = makeRefs({
    characters: [focus],
    world,
    focus,
    priorSummaries: [{ title: '第1章', summary: '出会い' }],
    sceneNote: '放課後の教室',
    timelineInfo: '8月31日 朝',
    stateInfo: '美咲→主人公: 信頼している',
  })

  it('同一入力なら byte 一致する（プロンプトキャッシュの前提）', () => {
    expect(buildSystemPrompt(session, refs)).toBe(buildSystemPrompt(session, refs))
  })

  it('セリフ例は口調の見本だと断って載せる', () => {
    const talker = makeCharacter({ id: 'c1', name: '美咲', exampleDialogues: '「またね」' })
    const out = buildSystemPrompt(session, makeRefs({ characters: [talker], focus: talker }))
    expect(out).toContain('セリフ例（口調の見本。この文をそのまま本文に使わない）:\n「またね」')
  })

  it('常時ロアは system に入る', () => {
    expect(buildSystemPrompt(session, refs)).toContain('町には古い灯台がある。')
  })

  it('キーワード一致ロアは system に入れない（1項目の出入りで system 全体が無効になるため）', () => {
    expect(buildSystemPrompt(session, refs)).not.toContain('旧校舎は封鎖されている。')
  })

  it('作者ノートは system に入れない（深さ3へ移した）', () => {
    expect(buildSystemPrompt(session, refs)).not.toContain('雨の描写を多めに')
  })

  it('あらすじ・現在の場面・時間・状態を見出し付きで載せる', () => {
    const out = buildSystemPrompt(session, refs)
    expect(out).toContain('【これまでのあらすじ】')
    expect(out).toContain('【現在の場面】\n放課後の教室')
    expect(out).toContain('【時間】')
    expect(out).toContain('【状態（現在）】')
  })

  it('直近の会話が変わっても system は変わらない（キャッシュを壊さない）', () => {
    const moved = { ...session, messages: [makeMessage({ id: 'm2', content: '二人は港へ向かった。' })] }
    expect(buildSystemPrompt(moved, refs)).toBe(buildSystemPrompt(session, refs))
  })

  it('新しい登場人物の方針は avoid/allow で文面が変わる', () => {
    const avoid = buildSystemPrompt({ ...session, newCharacterPolicy: 'avoid' }, refs)
    expect(avoid).toContain('新たに登場させないでください')
    expect(buildSystemPrompt(session, refs)).toContain('新しく登場させて構いません')
  })

  it('本文の形式は Web 小説の素の形（行頭の話者ラベルを求めない・@名前 の形式指示を含まない）', () => {
    const out = buildSystemPrompt(session, refs)
    expect(out).toContain('行頭に話者名や記号のラベルを付けないでください')
    expect(out).not.toContain('@名前')
    expect(out).not.toContain('セリフの出力形式')
  })
})

describe('小説形式の文体ルール（物語モードとロールプレイで分かれる）', () => {
  const focus = makeCharacter({ id: 'c1', name: '美咲' })
  const refs = makeRefs({ characters: [focus], focus })
  const novelSession = (mode: 'story' | 'roleplay') =>
    makeSession({
      mode,
      narrativeStyle: 'novel',
      characterIds: ['c1'],
      focusCharacterId: 'c1',
      messages: [makeMessage({ content: '本文' })],
    })
  const depthZeroOf = (mode: 'story' | 'roleplay') => buildMessages(novelSession(mode), refs).slice(-1)[0]?.content ?? ''

  it('物語モードは続きから書かせ、中心人物に自分で決めさせる', () => {
    const out = buildSystemPrompt(novelSession('story'), refs)
    expect(out).toContain(
      '- 1回の応答で1〜3段落。直前の文章の続きから書き始めます。すでに書いたことを言い直したり、同じ情景を描き直したりせず、次の出来事から始めてください。\n' +
        '- 1回の応答のなかで、状況を一つは動かしてください（誰かが決める・何かが分かる・誰かが来る／去る・時や場所が移る。小さな変化でかまいません）。\n' +
        '- 美咲は自分で考え、決め、動きます。読者の指示を待って立ち止まらせないでください。\n' +
        '- 応答の終わりを、毎回「迷い」や「何かの気配」で止めないでください。一度出した気配や謎は、数回のうちに中身を見せます。\n' +
        '- メタ発言は避けてください。',
    )
    expect(out).not.toContain('余白')
    expect(out).not.toContain('選択の余地')
    expect(out).not.toContain('（ユーザー）')
    expect(depthZeroOf('story')).toContain(
      '（直前の続きから、言い直さずに1〜3段落。地の文とセリフ「」を織り交ぜ、行頭に話者名のラベルは付けない。',
    )
  })

  it('ロールプレイは進め方の指示が別（利用者が中心人物を演じる）', () => {
    const out = buildSystemPrompt(novelSession('roleplay'), refs)
    expect(out).toContain(
      '- 1回の応答で1〜3段落。情景→会話→展開、と流れを作り、物語を前へ進めてください。\n' +
        '- 場面の終わりに、続きが気になる引きや美咲が行動したくなる余白を残してください。\n' +
        '- 美咲（ユーザー）の心情や決断を勝手に断定しすぎず、選択の余地を残してください。\n' +
        '- ユーザー入力は物語への介入・行動として自然に地の文へ取り込んでください。メタ発言は避けてください。',
    )
    expect(depthZeroOf('roleplay')).toContain(
      '（地の文とセリフ「」を織り交ぜて1〜3段落。行頭に話者名のラベルは付けない。',
    )
  })

  it('文章の癖と、既知の話の繰り返しを抑える指示は小説形式だけに入る', () => {
    for (const mode of ['story', 'roleplay'] as const) {
      const out = buildSystemPrompt(novelSession(mode), refs)
      expect(out).toContain(PROSE_RULES)
      expect(out).toContain(NO_RETELLING_RULE)
      expect(depthZeroOf(mode)).toContain('短い文の連なりでも真似ず')
      const chat = { ...novelSession(mode), narrativeStyle: 'chat' as const }
      expect(buildSystemPrompt(chat, refs)).not.toContain(PROSE_RULES)
      expect(buildMessages(chat, refs).slice(-1)[0]?.content).not.toContain('短い文の連なりでも真似ず')
    }
  })

  it('長さを決めていなければ、章がどれだけ長くなっても締めろという指示を足さない', () => {
    const at = (chars: number) => {
      const s = makeSession({
        ...novelSession('story'),
        scenes: [makeScene({ id: 's1' })],
        currentSceneId: 's1',
        messages: [makeMessage({ role: 'assistant', sceneId: 's1', content: 'あ'.repeat(chars) })],
      })
      return buildMessages(s, makeRefs({ characters: [focus], focus, currentSceneId: 's1' })).slice(-1)[0]?.content
    }
    expect(at(20000)).toBe(at(10))
  })

  it('〈区切りまで書く〉は本文ではない進行マーカーとして扱う', () => {
    expect(isMarkerContent(PACE_PROMPTS.wrap)).toBe(true)
  })
})

describe('自動でまとめる（章の長さを決めた物語だけ）', () => {
  const at = (chars: number, over: Partial<Parameters<typeof makeSession>[0]> = {}) =>
    makeSession({
      mode: 'story',
      narrativeStyle: 'novel',
      scenes: [makeScene({ id: 's1' })],
      currentSceneId: 's1',
      sceneGoalChars: 1000,
      messages: [makeMessage({ role: 'assistant', sceneId: 's1', content: body(chars) })],
      ...over,
    })
  const tail = (s: ReturnType<typeof at>) =>
    buildMessages(s, makeRefs({ currentSceneId: s.currentSceneId })).slice(-1)[0].content

  it('決めた長さに届くまでは付かず、届いたら付く', () => {
    expect(autoWrapOf(at(999))).toBe('none')
    expect(tail(at(999))).not.toContain(AUTO_WRAP_PROMPT)
    expect(autoWrapOf(at(1000))).toBe('on')
    expect(tail(at(1000))).toContain(AUTO_WRAP_PROMPT)
  })

  it('この章で外したら付かない。次の章ではまた付く', () => {
    const off = at(1000, { autoWrapOffSceneId: 's1' })
    expect(autoWrapOf(off)).toBe('off')
    expect(tail(off)).not.toContain(AUTO_WRAP_PROMPT)
    const next = at(0, {
      autoWrapOffSceneId: 's1',
      scenes: [makeScene({ id: 's1' }), makeScene({ id: 's2' })],
      currentSceneId: 's2',
      messages: [makeMessage({ role: 'assistant', sceneId: 's2', content: body(1000) })],
    })
    expect(autoWrapOf(next)).toBe('on')
  })

  it('送ったばかりの発言が長さを超えさせても、画面に出ていない指示は付けない', () => {
    const s = at(900, { mode: 'roleplay' })
    s.messages = [...s.messages, makeMessage({ id: 'u', role: 'user', sceneId: 's1', content: body(200) })]
    expect(autoWrapOf(s)).toBe('none')
  })

  it('完結した物語（エピローグ）には付けない', () => {
    expect(autoWrapOf(at(2000, { ending: { title: '終', decidedAt: 1 } as never }))).toBe('none')
  })
})

describe('buildMessages', () => {
  const scene = makeScene({ id: 's1' })
  const hist = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      makeMessage({ id: `m${i}`, role: i % 2 === 0 ? 'user' : 'assistant', sceneId: 's1', content: `本文${i}` }),
    )
  const refs = makeRefs({ currentSceneId: 's1' })

  it('system が先頭・深さ0が末尾に来る', () => {
    const session = makeSession({ scenes: [scene], currentSceneId: 's1', messages: hist(2) })
    const out = buildMessages(session, refs)
    expect(out[0].role).toBe('system')
    expect(out[out.length - 1].role).toBe('user')
    expect(out[out.length - 1].content).toContain('地の文とセリフ「」を織り交ぜ')
  })

  it('深さ3の1通は末尾から3件手前に入る', () => {
    const session = makeSession({
      scenes: [scene],
      currentSceneId: 's1',
      authorNote: '雨の描写を多めに',
      messages: hist(5),
    })
    const out = buildMessages(session, refs)
    // [system, 本文0, 本文1, 深さ3, 本文2, 本文3, 本文4, 深さ0]
    expect(out).toHaveLength(8)
    expect(out[3].content).toContain('【常に踏まえる重要事項】\n雨の描写を多めに')
    expect(out[4].content).toBe('本文2')
  })

  it('履歴が3件未満なら深さ3は system 直後へクランプされる', () => {
    const session = makeSession({
      scenes: [scene],
      currentSceneId: 's1',
      authorNote: '雨の描写を多めに',
      messages: hist(2),
    })
    const out = buildMessages(session, refs)
    expect(out[1].content).toContain('【常に踏まえる重要事項】')
    expect(out[2].content).toBe('本文0')
  })

  it('深さ3に入れるものが無ければ1通も差し込まない', () => {
    const session = makeSession({ scenes: [scene], currentSceneId: 's1', messages: hist(5) })
    expect(buildMessages(session, refs)).toHaveLength(7)
  })

  it('書き手への指示は固定枠を付けた user として送る', () => {
    const session = makeSession({
      scenes: [scene],
      currentSceneId: 's1',
      messages: [makeMessage({ role: 'user', kind: 'directive', sceneId: 's1', content: 'もっと暗く' })],
    })
    const out = buildMessages(session, refs)
    expect(out[1]).toEqual({ role: 'user', content: `${DIRECTIVE_HEADER}\nもっと暗く` })
  })

  it('空メッセージ（生成中の pending）は送らない', () => {
    const session = makeSession({
      scenes: [scene],
      currentSceneId: 's1',
      messages: [...hist(1), makeMessage({ id: 'p', sceneId: 's1', content: '', pending: true })],
    })
    expect(buildMessages(session, refs).map((m) => m.content)).not.toContain('')
  })

  it('窓が未確定なら現在シーンの発言だけを載せる', () => {
    const session = makeSession({
      scenes: [makeScene({ id: 's0' }), scene],
      currentSceneId: 's1',
      messages: [makeMessage({ id: 'old', sceneId: 's0', content: '前のシーン' }), ...hist(1)],
    })
    expect(buildMessages(session, refs).map((m) => m.content)).not.toContain('前のシーン')
  })

  it('窓が確定していれば過去シーンの原文も載せ、1つ手前のシーンは末尾だけ橋として足す', () => {
    const session = makeSession({
      scenes: [makeScene({ id: 's0' }), makeScene({ id: 's1' }), makeScene({ id: 's2' })],
      currentSceneId: 's2',
      rawWindowFromSceneId: 's1',
      messages: [
        makeMessage({ id: 'b', sceneId: 's0', content: '橋になる本文' }),
        makeMessage({ id: 'w', sceneId: 's1', content: '窓の中' }),
        makeMessage({ id: 'c', sceneId: 's2', content: '現在' }),
      ],
    })
    const contents = buildMessages(session, makeRefs({ currentSceneId: 's2' })).map((m) => m.content)
    expect(contents).toContain('橋になる本文')
    expect(contents.indexOf('橋になる本文')).toBeLessThan(contents.indexOf('窓の中'))
  })
})

describe('物語の発端（premise）', () => {
  const premise = '灯台が来年で消える町に、一人の若者が戻ってくる。'
  const story = { premise, genre: '現代・港町', opening: '', openingTitle: '' }
  const lead = premiseLeadText(premise)

  it('system の常設にはしない（ジャンルは残る）', () => {
    const out = buildSystemPrompt(makeSession({ story }), makeRefs())
    expect(out).not.toContain(premise)
    expect(out).toContain('ジャンル・トーン: 現代・港町')
  })

  it('最初のシーンの間は system の直後に前置きとして置く（深さ3がクランプされても先頭のまま）', () => {
    const session = makeSession({
      story,
      authorNote: '雨の描写を多めに',
      scenes: [makeScene({ id: 's1' })],
      currentSceneId: 's1',
      messages: [makeMessage({ sceneId: 's1', content: '導入文' })],
    })
    const out = buildMessages(session, makeRefs({ currentSceneId: 's1' }))
    expect(out[1]).toEqual({ role: 'user', content: lead })
    expect(out[2].content).toContain('【常に踏まえる重要事項】')
    expect(out[3].content).toBe('導入文')
  })

  it('シーンが1つも無い（最初の本文を書く前）でも置く', () => {
    const out = buildMessages(makeSession({ story }), makeRefs())
    expect(out[1].content).toBe(lead)
  })

  it('最初のシーンが原文の窓に入っていれば、後のシーンでも置く', () => {
    const session = makeSession({
      story,
      scenes: [makeScene({ id: 's0' }), makeScene({ id: 's1' })],
      currentSceneId: 's1',
      rawWindowFromSceneId: 's0',
      messages: [makeMessage({ id: 'a', sceneId: 's0', content: '導入文' })],
    })
    expect(buildMessages(session, makeRefs({ currentSceneId: 's1' }))[1].content).toBe(lead)
  })

  it('最初のシーンが窓から外れたら、導入文と一緒に消える', () => {
    const scenes = [makeScene({ id: 's0' }), makeScene({ id: 's1' }), makeScene({ id: 's2' })]
    const folded = makeSession({ story, scenes, currentSceneId: 's2', rawWindowFromSceneId: 's1' })
    expect(buildMessages(folded, makeRefs({ currentSceneId: 's2' })).map((m) => m.content)).not.toContain(lead)
    // 窓が未確定（＝現在シーンのみ）で、現在が最初のシーンでないときも置かない
    const unset = makeSession({ story, scenes, currentSceneId: 's2' })
    expect(buildMessages(unset, makeRefs({ currentSceneId: 's2' })).map((m) => m.content)).not.toContain(lead)
  })

  it('ロールプレイ・発端が空なら置かない', () => {
    const has = (out: ReturnType<typeof buildMessages>) =>
      out.some((m) => typeof m.content === 'string' && m.content.startsWith('【物語の発端】'))
    expect(has(buildMessages(makeSession({ story, mode: 'roleplay' }), makeRefs()))).toBe(false)
    expect(has(buildMessages(makeSession({ story: { ...story, premise: '  ' } }), makeRefs()))).toBe(false)
  })
})

describe('isStoryText', () => {
  it('通常の本文は真', () => {
    expect(isStoryText({ role: 'assistant', content: '雨が降っていた。' })).toBe(true)
  })

  it('書き手への指示は偽（分量を水増ししない）', () => {
    expect(isStoryText({ role: 'user', kind: 'directive', content: 'もっと暗く' })).toBe(false)
  })

  it('進行マーカーは偽', () => {
    expect(isStoryText({ role: 'user', content: CONTINUE_PROMPT })).toBe(false)
  })

  it('system は偽', () => {
    expect(isStoryText({ role: 'system', content: '何か' })).toBe(false)
  })
})

describe('旧版のシーン導入マーカー', () => {
  // 保存済みの物語に残っている文面そのもの（定数を参照せず、書き写しで固定する）
  const old = '（新しい場面が始まります。情景の導入から自然に書き始めてください。）'

  it('いまもマーカーと判定する（画面はこの判定を見る）', () => {
    expect(LEGACY_SCENE_START_PROMPT).toBe(old)
    expect(LEGACY_SCENE_START_PROMPT).not.toBe(SCENE_START_PROMPT)
    expect(isMarkerContent(old)).toBe(true)
    expect(isStoryText({ role: 'user', content: old })).toBe(false)
    expect(isSceneStartContent(old)).toBe(true)
    expect(isSceneStartContent(SCENE_START_PROMPT)).toBe(true)
  })
})

describe('choicesMessages の直近の本文', () => {
  it('進行マーカーと指示を落とし、本文だけを4件数える', () => {
    const user = (id: string, content: string) => makeMessage({ id, role: 'user', content })
    const session = makeSession({
      messages: [
        makeMessage({ id: 'a1', content: '本文一' }),
        user('u1', CONTINUE_PROMPT),
        makeMessage({ id: 'a2', content: '本文二' }),
        user('u2', PACE_DETAIL_PROMPT),
        makeMessage({ id: 'a3', content: '本文三' }),
        makeMessage({ id: 'd1', role: 'user', kind: 'directive', content: 'もっと暗く' }),
        user('u3', SCENE_START_PROMPT),
        makeMessage({ id: 'a4', content: '本文四' }),
        user('u4', PACE_SKIP_PROMPT),
      ],
    })
    const context = choicesMessages(session, makeRefs())[1].content
    expect(context).toBe('【直近の本文】\n本文一\n本文二\n本文三\n本文四')
  })
})

describe('endingContext', () => {
  it('全章のあらすじ・予定・マーカー無しの直近の本文が入る', () => {
    const session = makeSession({
      state: makeSessionState({ pending: [{ id: 'p1', when: '五月の終わり', what: '名簿を出す', bornAt: 0 }] }),
      messages: [
        makeMessage({ id: 'a1', content: '本文一' }),
        makeMessage({ id: 'u1', role: 'user', content: CONTINUE_PROMPT }),
        makeMessage({ id: 'a2', content: '本文二' }),
      ],
    })
    const refs = makeRefs({
      priorSummaries: [
        { title: '第1章', summary: '出会い' },
        { title: '第2章', summary: '約束' },
      ],
    })
    expect(endingContext(session, refs)).toBe(
      '【これまでのあらすじ】\n■ 第1章\n出会い\n\n■ 第2章\n約束\n\n' +
        '【まだ起きていないこと】\n- いつ: 五月の終わり / なに: 名簿を出す\n\n' +
        '【直近の本文】\n本文一\n本文二',
    )
  })

  it('予定が無ければ見出しを出さない', () => {
    expect(endingContext(makeSession(), makeRefs())).not.toContain('【まだ起きていないこと】')
  })
})

describe('selectRawScenes', () => {
  const scenesOf = (ids: string[]) => ids.map((id) => makeScene({ id }))
  const msgsOf = (spec: [string, number][]) =>
    spec.map(([sceneId, tokens], i) => makeMessage({ id: `m${i}`, sceneId, content: body(tokens) }))

  it('前回の窓が無ければ予算いっぱいまで古い方へ広げる', () => {
    const out = selectRawScenes(
      scenesOf(['s1', 's2', 's3']),
      msgsOf([['s1', 100], ['s2', 100], ['s3', 100]]),
      's3',
      1000,
    )
    expect(out.fromSceneId).toBe('s1')
    expect(out.bridgeTail).toBeUndefined()
  })

  it('予算に収まらない古いシーンは含めず、直前シーンを橋にする', () => {
    const out = selectRawScenes(
      scenesOf(['s1', 's2', 's3']),
      msgsOf([['s1', 100], ['s2', 100], ['s3', 100]]),
      's3',
      250,
    )
    expect(out.fromSceneId).toBe('s2')
    expect(out.bridgeTail).toEqual({ sceneId: 's1', tokens: RAW_WINDOW_BRIDGE_TOKENS })
  })

  it('前回の窓があれば古い方へは戻さない（畳んだものを拾い直さない）', () => {
    const out = selectRawScenes(
      scenesOf(['s1', 's2', 's3']),
      msgsOf([['s1', 100], ['s2', 100], ['s3', 100]]),
      's3',
      1000,
      's3',
    )
    expect(out.fromSceneId).toBe('s3')
    expect(out.bridgeTail).toEqual({ sceneId: 's2', tokens: RAW_WINDOW_BRIDGE_TOKENS })
  })

  it('超過したら予算の 60% に収まるまでまとめて落とす（毎シーン1つずつ滑らせない）', () => {
    const out = selectRawScenes(
      scenesOf(['s1', 's2', 's3', 's4']),
      msgsOf([['s1', 100], ['s2', 100], ['s3', 100], ['s4', 100]]),
      's4',
      250,
      's1',
    )
    // 400 > 250 → room=150 になるまで古い方から落とす
    expect(out.fromSceneId).toBe('s4')
  })

  it('本文が無いシーンが直前でも橋にはしない', () => {
    const out = selectRawScenes(
      scenesOf(['s1', 's2']),
      msgsOf([['s2', 100]]),
      's2',
      50,
      's2',
    )
    expect(out.fromSceneId).toBe('s2')
    expect(out.bridgeTail).toBeUndefined()
  })

  it('現在シーンが見つからなければ最後のシーンを起点にする', () => {
    const out = selectRawScenes(scenesOf(['s1', 's2']), msgsOf([['s2', 10]]), 'missing', 1000)
    expect(out.fromSceneId).toBe('s1')
  })

  it('シーンが1つも無ければ現在シーン id をそのまま返す', () => {
    expect(selectRawScenes([], [], 'x', 1000)).toEqual({ fromSceneId: 'x' })
    expect(selectRawScenes([], [], null, 1000)).toEqual({ fromSceneId: '' })
  })
})

describe('reviewSystem の成長・ロア追加', () => {
  it('あとで食い違うと困る事実だけに絞る指針が入る', () => {
    for (const part of ['a', 'all'] as const) {
      const text = reviewSystem(part, [])
      expect(text).toContain('**あとの場面で食い違うと困る事実だけ**')
      expect(text).toContain('**無いのが普通**')
      expect(text).toContain('その場にあった物の見た目の描写を写さない')
      expect(text).toContain('このシーンで初めて明かされた、その人物についての事実')
    }
  })

  it('関係性だけを出す分割には入らない', () => {
    const text = reviewSystem('b', [])
    expect(text).not.toContain('characterGrowth')
    expect(text).not.toContain('worldGrowth')
  })
})
