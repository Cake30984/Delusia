/**
 * 一行の前提からの起案（P4）の正規化。**純関数**（store を import しない）。
 *
 * 裏方 LLM が返した JSON（`KICKOFF_SCHEMA`）を、そのままライブラリへ置ける `World`／`Character` に詰める。
 * スキーマを無視する接続先・降格して素で投げた経路も通るため、**受け側で形を整えるのがここの仕事**:
 * 件数の上下限・空欄・名前のゆれは全部ここで吸収する（プロンプトで頼むだけにしない）。
 */
import type { Character, LoreEntry, RelationAspectDef, World, WorldStartPreset } from '../types'

/** 起案由来の素材に付ける印（ライブラリで後から見分けるため。P4） */
export const KICKOFF_TAG = '起案'

/** ロアの上限（世界の骨組みだけ。増やすと最初の1本が重くなる） */
const MAX_ENTRIES = 5
/** 関係性の次元（レビューがこの次元名でだけ書く。増やすと毎シーンの記述が薄くなる） */
const MAX_ASPECTS = 2
/** 起案する登場人物（先頭が中心人物） */
const MIN_CHARACTERS = 1
const MAX_CHARACTERS = 5

/** 件数の上限。**起案は絞り、利用者の注文で直すときは緩める**（「もう一人足して」を黙って捨てない） */
interface KickoffLimits {
  entries: number
  aspects: number
  characters: number
}
const DRAFT_LIMITS: KickoffLimits = { entries: MAX_ENTRIES, aspects: MAX_ASPECTS, characters: MAX_CHARACTERS }
const REVISE_LIMITS: KickoffLimits = { entries: 20, aspects: 6, characters: 12 }

/** 話者名の上限（`parseLine` が名前として拾う長さと揃える） */
const MAX_NAME_LEN = 24

/**
 * アバターの既定色。`store.ts` の `COLORS` と同じ並びだが、
 * ここは lib（store を import しない）なので**索引で配る**——起案した人物どうしの色が被らない。
 */
const COLORS = ['#7c5cff', '#ef6f6c', '#4cc9a4', '#f0a76b', '#5b8def', '#d77ad8', '#e0b341']

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function text(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/** 配列で受ける項目。**文字列で返ってきても拾う**（スキーマ無しの経路では改行区切りの1文字列が来る） */
function list(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : []
  return raw.map((x) => String(x).trim()).filter(Boolean)
}

function record(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
}

/**
 * 人物名の表記を整える。**空白を落とす**のが本体（P3 の罠）——
 * `matchCharacterByName` の前方一致は「七海 すず」と本文中の「七海」を結べず、
 * レビューが既知の人物を新キャラとして挙げ直してしまう。
 */
export function compactName(raw: string): string {
  return raw.replace(/\s+/g, '').slice(0, MAX_NAME_LEN)
}

export interface KickoffDraft {
  world: World
  /** **先頭が中心人物**（`Session.focusCharacterId` に据える） */
  characters: Character[]
  /** セッション名の候補 */
  title: string
}

/**
 * 起案結果を素材へ正規化する。読み取れなければ `null`（呼び出し側は空の下書きへ倒す）。
 * `premise` は利用者が書いた一行で、モデルが前提を返さなかった時の埋め草に使う。
 */
export function normalizeKickoff(
  raw: unknown,
  premise: string,
  limits: KickoffLimits = DRAFT_LIMITS,
): KickoffDraft | null {
  const root = record(raw)
  if (!root) return null
  const w = record(root.world) ?? {}
  const p = record(w.startPreset) ?? {}
  const line = premise.trim()

  // 名前は「見分けがつくこと」だけ担保する（同名は前方一致の照合が別人を拾うため落とす）
  const seen = new Set<string>()
  const characters: Character[] = []
  for (const item of Array.isArray(root.characters) ? root.characters : []) {
    const c = record(item)
    if (!c) continue
    const name = compactName(text(c.name))
    if (!name || seen.has(name)) continue
    seen.add(name)
    const now = Date.now()
    characters.push({
      id: uid(),
      name,
      persona: text(c.persona),
      speechStyle: text(c.speechStyle),
      appearance: text(c.appearance),
      // `Character.exampleDialogues` は「1行1セリフ」の1文字列（編集画面の textarea と同じ形）
      exampleDialogues: list(c.exampleDialogues).join('\n'),
      greeting: text(c.greeting),
      developments: [],
      avatar: { color: COLORS[characters.length % COLORS.length] },
      // 「起案」は残す＝起案由来だと後から辿れる（P4）
      tags: [...new Set([KICKOFF_TAG, ...list(c.tags)])],
      createdAt: now,
      updatedAt: now,
    })
    if (characters.length >= limits.characters) break
  }
  // 中心人物が居ないものは素材にならない（`focusCharacterId` 未選択＝開始できない）
  if (characters.length < MIN_CHARACTERS) return null

  // 起案のロアは**キーワード発火だけ**（常時注入は物語の向きを狭める。決定記録 §14）。
  // ゆえに keys が空の項目はどこからも注入されない＝死んだロアになるので、ここで落とす
  const entries: LoreEntry[] = (Array.isArray(w.entries) ? w.entries : [])
    .map((item) => record(item))
    .filter((e): e is Record<string, unknown> => !!e && !!text(e.content) && list(e.keys).length > 0)
    .slice(0, limits.entries)
    .map((e, i) => ({
      id: uid(),
      keys: list(e.keys),
      content: text(e.content),
      alwaysOn: false,
      enabled: true,
      order: i,
    }))

  const aspects: RelationAspectDef[] = (Array.isArray(w.relationAspects) ? w.relationAspects : [])
    .map((item) => record(item))
    .filter((a): a is Record<string, unknown> => !!a && !!text(a.name))
    .slice(0, limits.aspects)
    .map((a) => ({ id: uid(), name: text(a.name), guidance: text(a.guidance) || undefined }))
  // 次元が空のままだとレビューが stance だけの更新に落ちる（`newWorld` と同じ既定で肩代わりする）
  if (aspects.length === 0) aspects.push({ id: uid(), name: '信頼' })

  const startPreset: WorldStartPreset = {
    genre: text(p.genre),
    premise: text(p.premise) || line,
    opening: text(p.opening),
    openingTitle: text(p.openingTitle),
    openingSceneNote: text(p.openingSceneNote),
    initialDirective: text(p.initialDirective),
    startNow: text(p.startNow),
  }

  const name = text(w.name) || text(p.openingTitle) || line.slice(0, MAX_NAME_LEN) || '起案した世界'
  const now = Date.now()
  const world: World = {
    id: uid(),
    name,
    description: text(w.description) || line,
    entries,
    relationAspects: aspects,
    calendarFormat: text(w.calendarFormat) || undefined,
    startPreset,
    createdAt: now,
    updatedAt: now,
  }

  return { world, characters, title: name }
}

/** いまの素材を、起案と同じ形の JSON に戻す（相談して直すとき、下書きとしてモデルへ渡す） */
export function kickoffJsonOf(world: World, characters: Character[]) {
  const p = world.startPreset ?? {}
  return {
    world: {
      name: world.name,
      description: world.description,
      calendarFormat: world.calendarFormat ?? '',
      entries: world.entries.map((e) => ({ keys: e.keys, content: e.content })),
      relationAspects: world.relationAspects.map((a) => ({ name: a.name, guidance: a.guidance ?? '' })),
      startPreset: {
        genre: p.genre ?? '',
        premise: p.premise ?? '',
        opening: p.opening ?? '',
        openingTitle: p.openingTitle ?? '',
        openingSceneNote: p.openingSceneNote ?? '',
        initialDirective: p.initialDirective ?? '',
        startNow: p.startNow ?? '',
      },
    },
    characters: characters.map((c) => ({
      name: c.name,
      persona: c.persona,
      speechStyle: c.speechStyle,
      appearance: c.appearance,
      exampleDialogues: list(c.exampleDialogues),
      greeting: c.greeting,
      tags: c.tags.filter((t) => t !== KICKOFF_TAG),
    })),
  }
}

/** 返ってこなかった欄・空で返ってきた文字列は、元の値で埋める（直しの注文で中身を失わせない） */
function fillFrom(raw: Record<string, unknown> | undefined, base: object): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base }
  for (const key of Object.keys(base)) {
    const v = raw?.[key]
    if (v === undefined || v === null) continue
    if (typeof v === 'string' && !v.trim()) continue
    out[key] = v
  }
  return out
}

/**
 * 相談して直した結果を、**元の素材の id を保ったまま**当てる。純関数。
 * 人物は名前で突き合わせ、名前が変わった人物は同じ並び順の人物の改名とみなす（人数が同じときだけ）。
 * 起案が扱わない欄（顔・画像タグ・ロアの常時注入など）は元のまま残す。
 */
export function applyKickoffRevision(raw: unknown, world: World, characters: Character[]): KickoffDraft | null {
  const root = record(raw)
  if (!root) return null
  const base = kickoffJsonOf(world, characters)
  const rawWorld = record(root.world)
  const rawCast = (Array.isArray(root.characters) ? root.characters : [])
    .map((c) => record(c))
    .filter((c): c is Record<string, unknown> => !!c && !!compactName(text(c.name)))
  // 直した中身がどこにも無い返事（説明文だけ等）は失敗として扱う
  if (!rawWorld && rawCast.length === 0) return null

  const names = new Set(rawCast.map((c) => compactName(text(c.name))))
  const oldOf = (name: string, i: number): number => {
    const same = characters.findIndex((c) => compactName(c.name) === name)
    if (same >= 0) return same
    const renamed = rawCast.length === characters.length && !names.has(compactName(characters[i].name))
    return renamed ? i : -1
  }
  const cast = rawCast.map((c, i) => {
    const at = oldOf(compactName(text(c.name)), i)
    return { old: at >= 0 ? characters[at] : undefined, json: at >= 0 ? fillFrom(c, base.characters[at]) : c }
  })

  const worldJson = fillFrom(rawWorld, base.world)
  worldJson.startPreset = fillFrom(record(rawWorld?.startPreset), base.world.startPreset)
  const next = normalizeKickoff(
    { world: worldJson, characters: cast.length ? cast.map((c) => c.json) : base.characters },
    world.startPreset?.premise ?? '',
    REVISE_LIMITS,
  )
  if (!next) return null

  const oldByName = new Map<string, Character>(
    cast.length
      ? cast.flatMap((c) => (c.old ? [[compactName(text(c.json.name)), c.old] as const] : []))
      : characters.map((c) => [compactName(c.name), c] as const),
  )
  return {
    title: next.title,
    world: {
      ...world,
      ...next.world,
      id: world.id,
      createdAt: world.createdAt,
      startPreset: { ...world.startPreset, ...next.world.startPreset },
      entries: next.world.entries.map((e) => {
        const old = world.entries.find((o) => o.content === e.content || o.keys.some((k) => e.keys.includes(k)))
        return old ? { ...e, alwaysOn: old.alwaysOn, enabled: old.enabled } : e
      }),
      relationAspects: next.world.relationAspects.map((a) => {
        const old = world.relationAspects.find((o) => o.name === a.name)
        return old ? { ...a, id: old.id } : a
      }),
    },
    characters: next.characters.map((c) => {
      const old = oldByName.get(c.name)
      return old
        ? { ...old, ...c, id: old.id, avatar: old.avatar, developments: old.developments, createdAt: old.createdAt }
        : c
    }),
  }
}
