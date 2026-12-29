# AGENTS.md — デルシア（Delusia）

サークル **とかとかげ**（`tokatokage.com`）／製品名 **デルシア**（英字 `Delusia`。delusion（妄想）＋ -ia（土地名の接尾辞）の造語。由来「Delusion Story」は README に一行書くだけで、副題・併記にはしない）。Tauri の `productName` は `Delusia`、識別子 **`com.tokatokage.delusia`**（＝`%APPDATA%\<identifier>\` が保存先。公開後は変更不可）。
`cards.ts` の `extensions.aistorytelling` はカードのデータ形式キーなので改名しない。

好きな LLM（OpenRouter・OpenAI 互換・ローカル）で **AI が自動で書き進める物語を読む**／**キャラと会話する**、クライアント完結（BYOK）のアプリ。**配布するのは静的ホスティングに置く Web 版（Vite・PWA。P5）だけ。** Tauri 2 デスクトップ版（Windows・未署名）はコードを残してあるが**配布は凍結**（Release も BOOTH も出さない。`決定記録.md` §20）。機能は同じで、違うのは保存先・通信の制約・ファイル入出力だけ。UI 文言・コメント・ユーザーとのやり取りは日本語。

> **このファイルは「現在の状態」だけを書く。** 経緯・却下案は [`docs/決定記録.md`](docs/決定記録.md)、進行中の計画は [`docs/計画_レビュー対応.md`](docs/計画_レビュー対応.md)、完了済みの設計書は `docs/archive/`（**リンクを辿るとき以外は読まない**）。
> **ファイル編集を伴うコミットで、ここに書かれた振る舞い・規約・データモデルが変わるなら同じコミットで更新する。** 履歴は書かない（git がある）。

## コマンドと検証

- Web 版: `npm run dev`（Vite・5173）／デスクトップ版: `npm run tauri:dev`（初回は Rust ビルドで数分。5173 を共有するので Web dev と同時起動不可）
- 型: `npx tsc --noEmit`／テスト: `npm test`（`vitest run`）／ビルド: `npm run build`（`tsc && vitest run && vite build`）／配布: `npm run tauri:build`
- **変更後は必ず「`npx tsc --noEmit` → `npm run build`」を通す。**（`build` がテストも走らせる）
- **見た目・UX の確認は AI が自分で行う**（dev サーバ → 該当画面 → スクリーンショット → 判断。console エラー0件も確認。完了報告には「何を確認したか」を書く。ユーザーは UI 確認をしない）
- 純関数・store のロジックは **vitest** で確かめる（`src/**/__tests__/**/*.test.ts`・node 環境・jsdom なし）。テストが要るのは純関数と store のロジックだけで、描画は対象にしない
  - store を丸ごと動かすテスト（`src/__tests__/storyTurn.test.ts`）は `lib/openrouter` の `streamChat` と `lib/platform` の `stateStorage`/`checkpointStore` を `vi.mock` で差し替える＝ネットワークと IndexedDB を踏まない
  - 共通のダミーデータは `src/lib/__tests__/fixtures.ts`（既定値は空・無効に寄せ、テスト側が必要な欄だけ上書きする）
- Tauri 固有部（`appFetch`/`saveBlob`/ファイルストレージ/資格情報/OAuth）を触ったときだけ手動チェック → [`docs/開発環境と配布.md`](docs/開発環境と配布.md) §4
- 初回準備（Rust・Build Tools・Defender の除外）と配布ビルドの検証手順も同文書

## Git

- リモート `https://github.com/Cake30984/Delusia.git`／ブランチ `main`
- **1つの変更ごとに `git commit` → `git push origin main`。** メッセージは日本語で端的に
- `samples/`・`_ambient_work/`（撤去済み環境音の作業残骸）・`run.bat` は ignore 済みのローカル作業物。指示が無い限り触らない
- **public リポジトリ。** 秘密・個人情報（API キー・実在のメールアドレス・Windows のユーザー名を含むパス等）をコミットしない。作業機の `git config user.email` は GitHub の noreply アドレスにする
- **履歴は 2026-09-21 と 2026-09-27 に書き換え済み**（`git filter-repo` で撤去済み環境音・個人メール・Windows ユーザー名を含むパスを全履歴から除去し force-push）。それ以前のクローンは使わずに取り直す

## 技術スタックと基本方針

React 18 + TypeScript(strict) + Vite / zustand（`persist`）/ Tauri 2（`plugin-http`・`plugin-fs`・`plugin-dialog`・`plugin-opener`・`keyring`）。追加ライブラリは最小限。

- **環境差（Web/Tauri）は `src/lib/platform.ts` に閉じる。** `isTauri()` 分岐をそこ（と `imageStore.ts`）の外に書かない。Tauri の JS パッケージは必ず動的 import
- **LLM は OpenAI 互換 Chat Completions の SSE 一本**（`lib/openrouter.ts`）。プロバイダ差は `Provider` オブジェクトとヘッダ／`response_format` の降格で吸収する
- **素材（Character/World）は不変の再利用資産。** 物語中の変化はセッション側（`state`／`overlay`）に積む
- **状態はすべて prose**（数値・条件・フラグは持たない。`決定記録.md` §1〜2）
- 製品の位置づけは「挿絵入りの本」。立ち絵・背景・VN 的画面は作らない

## ディレクトリ

`src/types.ts` — 全データ型（**最初に読む**）／`src/store.ts` — zustand ストア（状態・全アクション・永続化の口・チェックポイント・描画の購読ヘルパ。4,500行の単一ファイル）／`src/App.tsx` — 行き先（store の `view`）ごとの画面の出し分け・画面をまたいで重ねて開くもの（`useOverlays`）・はじめての起動・通知・色と書体を `<html>` へ当てる・起動時処理／`src/styles/` — `tokens`/`base`/`layout`/`chat`/`reader`/`library`/`settings`/`panels`.css（`index.css` が順に import。色・書体・角丸・余白・z-index は `tokens.css`。色は `--bg`・`--ink`・`--sub`・`--line`・`--edge`・`--accent`・`--tint`・`--on-accent`・`--danger` だけを使う＝旧い名前（`--bg-elev`・`--text` 等）は消した。戻ってこないことを `lib/__tests__/legacyStyles.test.ts` が確かめる）／`src-tauri/` — Tauri シェル（`lib.rs`＝plugin 登録＋資格情報の save/load/delete、`oauth.rs`＝PKCE の 127.0.0.1 受け口、`capabilities/default.json`＝http は `http://*:*`/`https://*:*`・fs は `$APPDATA/**`、`installer-hooks.nsh`＝アンインストール時の資格情報削除、`tauri.conf.json` の `app.security.csp`＝**デスクトップ版の CSP の正**）／`src/starter/` — 既定コンテンツ（サンプルの世界観1・登場人物3・開始セッションの雛形。純データ＝`store.ts` を import しない）／`src/**/__tests__/` — vitest のテスト（`*.test.ts`。`src/lib/__tests__/fixtures.ts` は共通のダミーデータ）／`public/` — そのまま `dist/` へ入る静的ファイル（PWA。`manifest.webmanifest`・`sw.js`・`icon-192/512`・`icon-maskable-512`・`favicon.png`。アイコンはリポジトリ直下の `icon.png` から作った）／`scripts/` — 開発・実験用の node スクリプト（`baseline.mjs`＝対照実験の対照側。依存無し・`src/starter/index.ts` を Node の型剥がしで直接 import する。出力先 `scripts/out/` は ignore）

### `src/lib/`
- `platform.ts` — `isTauri`／`oauthPkceMode`（`listener`=Tauri／`redirect`=Web）／`isBrowserStorage`／`registerServiceWorker`（Web の本番ビルドでだけ `sw.js` を登録）／`appFetch`（Tauri は plugin-http で CORS-free。`omitOrigin` で Origin を外す＝ComfyUI 用）／`saveBlob`／`stateStorage`（Web: localStorage、Tauri: `data/state.json` をアトミック書込＋500ms デバウンス＋close 時 flush）／`backupStateSnapshot`／`blockStateWrites`／`CheckpointStore`（Web: IndexedDB、Tauri: `data/checkpoints/<sessionId>/<nodeId>.bin`）／`SessionStore`（Web: IndexedDB `aist-sessions`、Tauri: `data/sessions/<id>.json`。1件＝`{v, session}` で版番をレコードごとに持つ・**読み書きは id ごとに直列化**・`scheduleSessionWrite`＝500ms デバウンス・`deleteSessionRecord`＝取り消してから削除・Web はタブが隠れた時点で flush）／資格情報（`hydrateProviderSecrets`・`stripApiKeyForPersist`）
- `openrouter.ts` — `streamChat`（SSE・`usage` 取得）／`fetchModels`（`name` が無い一覧＝Gemini の OpenAI 互換・Anthropic の `display_name` は id 等で必ず埋める。空だと ModelPicker の検索で落ちる）／`withCacheControl`（Anthropic 系にだけ `cache_control` を2箇所）／`jsonSchema`+`jsonMode` を渡すと `response_format`（弾かれたら schema→object→なし と1段ずつ落として再送し、通った段をモデルごとにプロセス内で記憶）
- `providers.ts` — `Provider` 型・プリセット（OpenRouter / OpenAI / Gemini / Claude / DeepSeek / Groq / カスタム。Gemini・Claude も `kind:'openai'` で URL だけ入った独立の選択肢）・`parseModelRef`/`makeModelRef`・**接続先が使えるかの判定**（`isLocalEndpoint`/`requiresApiKey`/`isProviderUsable`。ローカル宛はキー不要・OpenRouter 用ヘッダも送らない）・`isAnthropicEndpoint`（Anthropic 直叩きはブラウザ用ヘッダ `anthropic-dangerous-direct-browser-access` を付け、`/models` はネイティブ API の形＝`x-api-key`）
- `prompts.ts` — 本編の3層組み立て（`buildSystemPrompt`/`buildMessages`/`selectRawScenes`）と裏方プロンプト全部（選択肢・レビュー A/B/T・次シーン候補・結末提案・エピローグ・幕間・キャラ起案・画像起案・物語の起案）。進行マーカーは `MARKER_PROMPTS`/`isMarkerContent`（保存済みの本文との完全一致なので、文面を変えるときは旧文面を `LEGACY_*` 定数にして残す）、本文判定は `isStoryText`/`sceneCharsOf`
- `jsonSchemas.ts` — 裏方 LLM の JSON スキーマ（`reviewSchema(part)`/`CHOICES_SCHEMA`/`ENDING_PROPOSALS_SCHEMA`/`NEXT_SCENE_SCHEMA`/`IMAGE_DRAFT_SCHEMA`/`CHARACTER_DRAFT_SCHEMA`/`KICKOFF_SCHEMA`/`KICKOFF_REVISE_SCHEMA`）と `jsonModeFor(model, models)`（OpenRouter の `supported_parameters` 優先・無ければ名前で推定）
- `kickoff.ts` — 一行からの起案結果を `World`/`Character` へ詰める純関数（`normalizeKickoff`・`KICKOFF_TAG`）と、相談して直した結果を元の id のまま当てる `applyKickoffRevision`。件数の上下限・空欄・名前の空白は**受け側のここで**吸収する（スキーマでは縛らない）
- `callTuning.ts` — 呼び出しの種類（`LlmRequestKind`）ごとの推論（`ReasoningLevel`＝未設定はおまかせ／off／low／medium／high）と出力の上限（`MaxTokensMode`＝`unlimited`／`app`）。**既定は本編だけ `app`（物語ごとの最大トークン）・裏方は `unlimited`（`max_tokens` を送らない）**。呼び出し側は `callTuningFor(kind, アプリの上限, provider, model)`（store）を `streamChat` の引数へ展開する
- `json.ts` — `extractJson`（修復フォールバック付き）／`partialString`（ストリーミング途中の JSON から文字列値を読む）
- `names.ts` — `matchCharacterByName`（名前解決の唯一の窓口。レビューの発見キャラが既知の人物を誤検出しないため）／`NARRATION_NAMES`。本文は素のテキスト＝行タグのパーサは無い（構造化出力は 2026-09-21 に撤去。旧データの `@名前「」` は `schema.ts` の `flattenSpeakerTags` が移行で剥がす）
- `lorebook.ts` — ロアを `alwaysOn`（system）とキーワード一致（深さ3・直近6件窓）に分ける
- `tokens.ts` — 文字数（ユーザー向け）とトークン（コスト・窓）の単位。閾値 `SCENE_WIND_DOWN_CHARS`(3000)/`SCENE_WRAP_UP_CHARS`(4500)/`RAW_WINDOW_TOKENS`(12000)
- `schema.ts` — 版番（`APP_STATE_VERSION`=2／`SAVE_DATA_VERSION`=5／`CASSETTE_DATA_VERSION`=5）と移行連鎖
- `version.ts` — `APP_VERSION`（`vite.config.ts` が package.json から注入）・`compareVersions`
- `io.ts` — `downloadBundle`/`downloadBlob`（内部で `saveBlob`）／`parseBundle`（未知キーは捨てずに持ち回る）
- `cards.ts` — キャラカード（`chara_card_v2` 互換）／世界カード（`aist_world`）／カセット（`aist_cassette`）の書き出し・解釈。**読み込み検証は `validateCard` 1本**（`minRuntimeVersion`／`spec`／`spec_version`）。`freshSessionOf` で開始状態へ初期化
- `png.ts` — tEXt チャンク読み書き（数MB級は `push(...spread)` 禁止＝セグメント連結）
- `imageStore.ts` — 画像 blob ストア（Web: IndexedDB、Tauri: `data/images/`）。`putImage`/`getImage`/`gcImages`/`useImageUrl`。localStorage に画像を入れない
- `imageGen.ts` — 画像生成の抽象層。`generateImage` → `ImageGenResult{blob,cost?}`。種別は **`openrouter-image`（`/images`・コストを返す唯一の種別）／`comfyui`（`/prompt`→`/history`→`/view`）／`openai-image` の3つ**（`IMAGE_PROVIDER_KINDS`。旧 civitai/modelslab は persist から `merge` で読み捨てる）。定型タグの結合は `combineWithDefaults` の1箇所
- `comfyWorkflow.ts`（API Format ワークフローのリンク追跡による自動注入・純関数）／`promptTags.ts`／`imageSetup.ts`（初回案内を断ったかの非永続フラグ）／`cost.ts`（課金単位のまま表示。現在は usd のみ）／`imageJobs.ts`（ジョブ型・AbortController の Map・`useBlobUrl`）／`avatarGen.ts`
- `storyExport.ts` — 物語の書き出し（plain/markdown/挿絵つき markdown・分岐時点も可・`isBackstage` で指示とマーカーを落とす）／`storyCard.ts` — 共有用の1枚画像（1080×1350）
- `oauthPkce.ts` — OpenRouter OAuth（PKCE）。Tauri は `startOpenRouterOAuth`（Rust の一回きり受け口。`state` 無しなので nonce 入り URL で代替）、Web は `redirectToOpenRouterOAuth` → 戻りで `pendingOAuthRedirect`／`completeOpenRouterOAuthRedirect`（`code_verifier` はそのタブの `sessionStorage`。成否によらず使い捨て）。UI の可否判定は `openRouterOAuthAvailable` 1本／`checkpoint.ts`（gzip）／`dialogs.ts`（`appConfirm`/`appPrompt`/`appChoices`）／`modalStack.ts`／`shortcuts.ts`（`Ctrl+K` 何をしますか・`Ctrl+1/2/3`＝物語・キャラクターと世界観・表示と設定・`Ctrl+G` 続ける・`Ctrl+.` 没入）／`nav.ts`（画面の行き先＝store の `view`＋`activeId` をブラウザの履歴へ積み、戻るで戻す。ルーターは入れない。`useIsMobile`＝767px 以下でモバイルの骨組み。`useOverlays`＝画面をまたいで重ねて開くもの）／`commands.ts`（「何をしますか」の一覧。PC の Ctrl+K とモバイルのメニューのページが共有。純関数 `buildCommands`）／`useCardDrop.ts`／`useMultiSelect.ts`

### `src/components/`
- 画面（行き先）: `home`＝`HomePage`／`sessions`＝`ChatPanel`／`review`＝`ReviewPage`／`panel`＝`reader/StoryPanel.StoryPanelPage`（モバイル）／`new`＝`NewStoryPage`／`characters`・`worlds`・`cassettes`＝`LibraryPage`／`system`＝`settings/SettingsPage`／`color`＝`settings/ColorEditor`／`menu`＝`CommandPalette.MenuPage`（モバイル）
- 骨格: `WebStorageNotice.tsx`（ブラウザ版の保存先の初回案内。P5）／`PageHeader.tsx`（物語以外の画面の上端。`HomeButton`・`CommandButton`）／`HomePage.tsx`（続きから・一行で書いてそのまま起案・ほかの物語）／`StoryList.tsx`（ほかの物語の一覧。1行＝題・第N章・日付・⋯。D&D 取込）／`NewStoryPage.tsx`（新しい物語を始める1つの入口。一行から＝起案／カセットから＝棚から選ぶ／白紙から＝物語の設定。ロールプレイは白紙からの選択肢。サンプルの物語もここから）／`LibraryPage.tsx`（キャラクターと世界観。キャラクター・世界観・カセットの3タブ。「＋作る」は上端）／`ChatPanel.tsx`（物語を読む画面の組み立て。PC は左に章の一覧・中央に本文と次の一手・右に余白の注記、モバイルは本文と次の一手。状況・分岐・挿絵のパネルは PC は右に重ね、モバイルは行き先 `panel` の1枚のページ）／`reader/`（`StoryBody.tsx`＝章・本文1件・挿絵の描画／`NextMove.tsx`＝本文の末尾の「次の一手」。書いている最中は止める、書けなかったら「もう一度」／`ChapterList.tsx`／`MarginNotes.tsx`／`ReaderHeader.tsx`／`StoryPanel.tsx`＝状況（`StatusView`＋`DiscoveryView`）・分岐としおり（`BranchTreeModal.BranchTreeBody`）・挿絵（`GalleryModal.GalleryBody`）の3タブ。開閉は `nav.openStoryPanel`／`closeStoryPanel`。挿絵の画面は物語の画面が開く＝ほかからは `useOverlays.illustrateRequest` を置く）／`ImageJobsDialog.tsx`（画像生成ジョブ。重ねて開く画面。入口は完了の通知の「選ぶ」・上端の進み具合・何をしますか）／`CommandPalette.tsx`（PC の重ねて開く版と、モバイルの `MenuPage`）／`FirstRunWizard.tsx`（はじめての起動。アプリの上に全面で重ねる1枚のページ。1＝書き手を選ぶ（OpenRouter＝おすすめ・ほかの接続先＝ローカル LLM と OpenAI 互換の API の2枚のカード＋つながるか試す。モバイルも同じ2枚で、ほかの接続先の Base URL は PC・モバイルとも空から）→2＝最初の物語を一行で（起案して「新しい物語を始める」へ）・サンプルの物語・あとで）／`settings/`（表示と設定＝行き先 `system`。`SettingsPage.tsx`＝PC は左に項目の一覧・右に中身、モバイルは表示を最初のページに置きほかの項目は1枚ずつ。項目は `useOverlays.subPage`＝履歴に積む・`nav.openSettings(項目)` で開く／`DisplaySettings.tsx`＝明るさ・色・本文の書体・文字の大きさ・行の間隔・本文の幅・話し手の絵・セリフの色・没入モード／`WriterSettings.tsx`＝書き手の接続先（つながるか試す・モデル一覧）と既定のモデル／`SettingsSections.tsx`＝AI 呼び出しの詳細・使った金額・データの書き出しと読み込み・このアプリについて／`ColorEditor.tsx`＝色を作る・直す＝行き先 `color`。3色×明暗のタブ・見本・警告と近い色で直す・細かく決める）／`ImageProviderSettings.tsx`（挿絵の接続先。中身の並びは P9 より前のまま）
- 共通部品: `ModalShell`（全モーダル。`dirty` で破棄確認）／`DialogHost`／`MenuPopover`／`ZoomOverlay`（`document.body` へポータル）／`icons.tsx`（自前 SVG。絵文字・文字記号は使わない）／`EntityAvatar`／`NumberInput`／`CsvInput`／`HelpDetails`／`ActivityIndicator`／`IntroTagDefEditor`・`IntroTagFields`
- Play: `ReviewPage.tsx`（章を閉じる＝行き先 `review` の1枚のページ。PC は2列・モバイルは1列。確定前は呼び出し単位の進行表示。まとめが始まった瞬間に App がこのページへ移し、「本文に戻る」はまとめを捨てない＝次の一手から開き直せる）／`SceneEditor`／`StoryLogModal`（あらすじ一覧）／`StatusPanel`・`DiscoveryPanel`（編集）／`EndingModal`（結末の提案）／`InterludePanel`（幕間）／`CharacterDraftModal`（発見キャラの起案→`CharacterEditor` draft）／`ImageGenModal`／`StoryExportModal`
- Library: `library/CharacterLibrary`・`WorldLibrary`（PC は左に一覧・右にその場で直す編集、モバイルは一覧と1枚の編集。選び方は `useLibraryEditing`＝未保存なら確かめる・物語から指名されたもの＝`nav.openInLibrary` を開く）・`CharacterEditor`・`WorldEditor`（どちらも `inline` でその場で開く。キャラクターの編集は発見キャラのキャラ化ではモーダルのまま）・`CassetteLibrary`（カードの一覧のまま）・`AvatarField`・`LibraryMultiSelect`／`CassetteEditor.tsx`／`SessionEditor.tsx`（基本／物語／進行／AIと出力 の4タブ）

## データモデル（要点）

型定義と各フィールドの意味は `src/types.ts` のコメントが正。ここは関係だけ。

- **Provider**（LLM 接続先）／**ImageProvider**（画像接続先）— どちらも persist のみ・**エクスポートに含めない**。Tauri では `apiKey` を資格情報ストアへ分離し `state.json` には空で書く
- **Character** — 人格・口調・外見・セリフ例・`developments`（成長ログ）・`avatar`・`imagePrompt?`・`tags`。中心人物も同じ型
- **World** — `description`（常時）＋`entries: LoreEntry[]`（`keys`/`alwaysOn`/`enabled`）＋`relationAspects`（関係性の次元）＋`calendarFormat?`＋`startPreset?: WorldStartPreset`（セッション作成時に**コピー**される推奨初期設定。素材側は不変）
- **Session** — `characterIds`／`worldId`／**`focusCharacterId`**（中心人物・必須。空文字＝未選択で開始不可）／`authorNote`／`story: StorySetup`（genre/premise/opening/openingTitle/initialDirective）／`scenes`／`currentSceneId`／`narrativeStyle`／`reviewSplit?`／`rawWindowFromSceneId?`／`newCharacterPolicy?`／`state`／`overlay`／`endingGoal?`／`ending?`／`archived?`／`originCassetteId?`／`messages`／`usage?`（このセッションの累計。下記）／`model`・`reviewModel`・`choicesModel`／`temperature`／`maxTokens`
- **SessionState** — `relations: Relation[]`（キャラ→中心人物の有向 prose。`stance`＋次元ごとの `note`）／`moods`／`now`（自由文字列）／`place`／`presentIds`／`situation`／`pending: PendingSlip[]`（`when`/`what`）／`recentDone`
- **SessionOverlay** — `lore`（発見ロア）／`characterDevelopments`。素材を汚さないための上乗せ。本編には素材＋overlay の実効ビュー（`effectiveWorld`/`effectiveCharacter`）で注入。`promoteOverlay*` で素材へ **move**
- **Scene** — `title`/`note`（時・場所・居る人物）/`summary`/`timeLabel?`/`foreground?`（突き合わせ済みの一文）/`illustrations?`/`interludes?`/`endedAt?`
- **Message** — `role`/`characterId?`/`sceneId?`/`content`/`choices?`/`truncated?`/`pending?`/`kind?: 'directive'`（書き手への指示。判定は `isDirective`）
- **AppState 直下（Session の外に置くもの）** — `branchTrees: Record<sessionId, BranchTree>`／`sessionImageLogs`／`cassettes: Cassette[]`／`ui: UiPrefs`／`defaultModelRef`／`callTuning`（System の「AI 呼び出しの詳細設定」。エクスポート除外）／`favoriteModels`／`lastImageProviderId`／`lastDraftModel`／`starterSeeded`（既定コンテンツを一度入れたか）／`storageNoticeSeen`（ブラウザ版の保存先案内を出したか。P5）。**`branchTrees`・`sessionImageLogs` を Session に入れない**（スナップショットに含まれて再帰肥大・復元で巻き戻る）
- **非永続（`partialize` 除外）** — `imageJobs`/`imageJobToasts`/`reviewProgress`/`sceneReview`/`endingProposals`/`interludeReflection`/`characterDraftQueue`/`scrollTarget`/`usageLog`/`schemaError`/`modelsByProvider`/各 `is*` フラグ
- **BranchNode/BranchTree** — `{id,parentId,kind:'action'|'scene',label,timeLabel?,createdAt,imageIds,bytes,ending?,star?,branchName?,anchorMessageId?}`／`{currentId,nodes}`。実体（gzip した Session）は `CheckpointStore`
- **Cassette** — `{id,title,description,coverImageId?,session(開始状態),createdAt}`。棚に置く配布単位。`playCassette` が新セッションへ複製し `originCassetteId` を刻む
- **SessionUsage**（`Session.usage?`）— `{promptTokens, completionTokens, cost?}`。**加算は `recordUsage` の1か所だけ**（本編も裏方もそこを通る）。単位は提供元が返したまま＝トークンと USD（円換算しない）。**分岐の復元では巻き戻さない**（`restoreCheckpoint` の passthrough。使った額は本文の進行と結合していない）。`freshSessionOf` が落とすのでカセットには載らない

## ModelRef

モデル系フィールドは `"providerId::modelId"`。区切り無しは `providers[0]` へフォールバック、空文字は上位へ継承。解決: 本編 `session.model`／レビュー `reviewModel → model`／選択肢 `choicesModel → model`（`mainModelOf`/`reviewModelOf`/`choicesModelOf`）。新規セッションとカセット開始は `defaultModelRef`（未設定なら `DEFAULT_MODEL`）を刻む。カセット下書きはモデル参照を持たない。

## 永続化とスキーマ版番

- **保存先は2つ**。入れ物＝`PERSIST_KEY`（Web: localStorage／Tauri: `data/state.json`）に**軽い状態だけ**（素材・カセット・分岐木・画像記録・UI・接続先）。**セッション本体は `SessionStore`**（Web: IndexedDB `aist-sessions`／Tauri: `data/sessions/<id>.json`）に1件＝1レコード（`{v, session}`。`v` はそのレコードのセーブ版番）
- 読み書きの口は store.ts の `appStateStorage`（`createJSONStorage` は使わない）。**読み**＝軽い状態に `sessions` を差し込んでから persist へ返す（`migrate`・`merge` の移行と正規化を素通しさせるため）。**書き**＝`partialize` から `sessions` を外し、ハイドレーション後の購読（`startSessionPersistence`）が**参照比較で変わった1件だけ** `scheduleSessionWrite`（500ms デバウンス）へ流す。消えた id は `deleteSessionRecord`。**`pending` メッセージを持つセッションは書かない**（生成中は書かず完了時の1回にまとめる）
- 旧形式（入れ物に `sessions` がある）は起動時に一度だけ `SessionStore` へ移し、**原文を `state.json.bak`／`${PERSIST_KEY}-bak` へ残してから**軽い状態で上書きする。移せなければ封印して案内へ（本体を失わせない）
- 版番は3系統: `APP_STATE_VERSION`（入れ物＝zustand の `migrate`）／`SAVE_DATA_VERSION`／`CASSETTE_DATA_VERSION`（後2つは `partialize` が `schemaVersions` として書き、`merge` で毎回判定）。移行は `migrations[from]` を1段ずつ。**段を飛ばす一発変換を書かない**。セッションを触る段は `sessionMigrations` が本体で、`saveDataMigrations` は**そこから導出**する（＝**セッション以外を触るセーブの段をそこへ直接足さない**。レコード経由の読み出しでは走らない）。1件ぶんを上げるのが `migrateSession`
- 読めなかったら `blockStateWrites()` で書き込みを封印し `schemaError` → App.tsx が案内画面（入れ物と本体、両方の場所を提示）。「無視して続ける」は作らない。**壊れたセッション1件では封印しない**——その1件だけ飛ばして件数を `infoNotice` に出す（保存先のデータは消さない）
- **スキーマ変更の手順**: 型 → 初期値/factory → `exportBundle`/`importBundle` → `partializeAppState` → 破壊的なら該当版番 +1 と移行関数1本（セッションを触るなら `sessionMigrations` へ）。persist キーは変えない
- チェックポイント: 3契機で自動記録（本編生成の正常完了＝action／編集・削除直後＝action／シーン終了確定＝scene）。`stableSessionJson` 一致なら積まない。書込は sessionId ごとに直列化

## プロンプトの構造

本編は **system／深さ3／深さ0 の3層**（`prompts.ts`）。理由はプロンプトキャッシュの粒度がメッセージ単位だから（system が1文字変わると全体が無効）。

| 層 | 変わる頻度 | 中身 |
|---|---|---|
| system（`buildSystemPrompt`） | **シーン境界でのみ** | 世界観概要＋常時ロア／これまでのあらすじ／【現在の場面】＝`scene.note`／【時間】＝`state.now`／【状態】＝関係性 prose・気分／登場人物定義（中心人物ラベル付き。セリフ例は「口調の見本。そのまま使わない」と断って渡す）／新しい登場人物の方針／【中心人物】／【目指す結末】／物語設定（ジャンル・最初のシーンだけ初期方向付け）／文体ルール（Web 小説の素の形＝セリフは「」・行頭に話者ラベルを付けない。小説形式は文章の癖を抑える `PROSE_RULES` と既知の話を繰り返させない `NO_RETELLING_RULE` を両モード共通で入れる。小説形式の進め方の指示はモードで別: 物語＝続きから書く・状況を一つ動かす・中心人物が自分で決める／ロールプレイ＝余白と選択の余地を残す。深さ0の再掲も同じ分け方） |
| 深さ3（履歴末尾から3件手前。足りなければ system 直後） | 毎ターン | 【今回の場面に関わる設定】＝キーワード一致ロア／【常に踏まえる重要事項】＝`authorNote`＋`CONSEQUENCE_CLAUSE` |
| 深さ0（末尾） | 毎ターン | 【今回の応答】話者指定（会話劇）／【いまの状況】＝`scene.foreground`／形式と文の長さの短い再掲。章の長さを決めた物語（`sceneGoalChars`）だけ、超えている間【章のまとめ】＝`AUTO_WRAP_PROMPT`。画面のチェックと同じ `autoWrapOf` で判定し、**読者に見えない・外せない締めの指示は入れない**（`決定記録.md` §22・§23） |

- 履歴に載せるシーン範囲は `session.rawWindowFromSceneId`（`selectRawScenes`・`beginScene` だけが決める。**シーン途中で動かさない・古い方へ戻さない**）。窓の1つ手前のシーンは末尾だけ「橋」として足す
- **発端（`story.premise`）は system に置かない。** 最初のシーンが窓に入っている間だけ、system の直後に `premiseLeadText` の固定枠の user 1通として送る（保存しない）。窓から外れたら導入文と一緒に消え、最初のシーンのレビューにだけ渡して要約へ溶け込ませる（`決定記録.md` §15）
- `kind:'directive'` の入力は `DIRECTIVE_HEADER` の固定枠で user として送る。裏方の文脈・書き出しからは落とす
- 進行マーカーも裏方の文脈・書き出しからは落とす（本文かどうかの判定は `isStoryText`）
- `withCacheControl` は Anthropic 系にだけ system 末尾と深さ3の手前にマーカーを付ける

**裏方の呼び出し**（すべて `reviewModelOf`/`choicesModelOf` のモデル・対応モデルなら JSON スキーマ固定）:

| 呼び出し | いつ | 入力 |
|---|---|---|
| レビュー A（要約・次シーン候補・成長・ロア追加・新キャラ） | シーン終了 | 本文 transcript＋素材 |
| レビュー B（関係性 prose 全文書き直し・気分） | シーン終了（A と並列。`reviewSplit===false` なら A/B を1本） | 同上 |
| トラッカー T（`now`/`place`/`presentIds`/`situation`/`pending` の add・done／`foreground`） | シーン終了（A/B と並列） | 本文＋現在＋予定＋名前だけ |
| 選択肢 | 〈展開を選ぶ〉を押したとき | `choicesMessages`（専用に圧縮） |
| 結末の提案 | 「終わり方を考える」 | `endingContext`＝人物の一言・状態・あらすじ全章・未消化の予定（`pending`）・直近の本文4件 |
| エピローグ | 確定時 | 本編と同じ組み立て（新しいシーンの user 1通 `epiloguePrompt`＝いまの場面の続きから書かせる） |
| 幕間／幕間の反映 | 終了シーンで生成／「関係性へ反映」 | そのシーン本文＋関係 prose |
| キャラ起案／画像起案 | レビュー承認／挿絵・アバター生成 | 本文＋定義 |
| 物語の起案 | 「一行から始める」 | 利用者が書いた一行だけ（既定モデル・素材は無い） |

→ **シーン終了1回＝3呼び出し、1ターン＝1呼び出し。** 無料枠（OpenRouter 未課金 50 req/日）では短編1本/日が上限になる。

## 主要な振る舞い

- **開始**: `startStory()`。`focusCharacterId` 未選択なら拒否。導入文（`story.opening`）があれば AI 生成せず書かれたまま最初の assistant メッセージに載せる
- **物語モード（読者モデル）**: 入力はすべて `kind:'directive'`。主操作は「続ける」（`continueStory(pace)`。`PACE_PROMPTS` のマーカーを user に積む）／〈もっと詳しく〉〈先へ飛ばす〉、章が長くなったときの案内から〈区切りまで書く〉（その1回だけ締めさせる。章の長さを決めた物語では、代わりに入力欄の上へ外せる「自動でまとめる」が出る）／「やり直す」（`regenerate`＝現在シーン末尾の assistant を捨てて再生成）／〈展開を選ぶ〉（`pickDirection`）。ロールプレイだけ「演じて書く／書き手に指示」のチップが残る
- **生成** `runCompletion`: `isProviderUsable` 判定 → 空の pending メッセージを積む → `streamChat` → 一時エラーは最大3回リトライ（何も受信していない時のみ）→ `finish_reason==='length'` なら `truncated`（「続きを生成」`continueLast` は同一メッセージへ追記）→ チェックポイント記録
- **二重送信ガード** `claimStoryTurn(sessionId, parentNodeId)`: 物語を進める操作（`send`/`continueStory`/`continueLast`/`regenerate`/`regenerateFrom`/`startStory`/`beginScene`）は `ensureLineTip` をこれ経由で呼ぶ。`isStreaming` を見てから `await ensureLineTip` が返るまでは生成が始まっていないので、**同期でロックを立ててから待つ**。生成を伴わない操作（`editMessage`/`deleteMessage`/`prepareSceneReview` 等）は `ensureLineTip` を直接呼ぶ
- **中断**は用途別の `mainController`/`choicesController`/`reviewController`（ストア生成関数のスコープ）。**`signal` は必ず各呼び出しのローカル `controller` から取り、後片付けも同一性を見てから行う**——共有変数から読み直すと、並行する別の生成が終了時に null を入れた瞬間に落ちる
- **シーン終了**: `prepareSceneReview` が A/B/T を並列に投げ、`reviewProgress` で進行を見せる（呼び出し1本＝1行）→ `ReviewPage` で編集・承認（AI の案は全部選ばれた状態で開く。新しい人物だけ既定で外す）→ `confirmSceneReview`（overlay 追記・`applyReviewToState`・`applyTrackerToState`・新シーン作成・チェックポイント scene）→ `beginScene`（窓を確定し導入マーカーを積んで生成）
- **上書きガード** `ensureLineTip(sessionId, parent)`: 物語操作の冒頭で、現在地より先にある**保護なし**の子サブツリーを削除する（保護＝`branchName`/`star`/`ending` を含む）。scene ノードを含む削除だけ3択（残す→命名／上書き／中止）。分岐を作る操作（`branchFromMessage`/`branchFromNode`）は先端に名前を付けて保護してから巻き戻す。シーン境界をまたぐ巻き戻しは `rewindScenesFor` で置き去りシーンを落とす
- **復元と移動**: `restoreCheckpoint` はスナップショットで全置換（`title/model/reviewModel/choicesModel/temperature/maxTokens/archived` だけ現在値維持）。`navigateToNode` はパス外なら線の先端を復元して該当メッセージへスクロール（`scrollTarget`）。復元自体は何も消さない
- **結末**: `proposeEndings` → `setEndingGoal`（system の【目指す結末】）または `concludeStory`（エピローグシーンを書いて `ending` 確定 → 進行系を隠し「やり直す」だけ残す）。分岐で戻れば未確定
- **幕間**: 終了シーンの末尾に `generateInterlude(sceneId, characterId)`（中心人物以外）。`reflectInterlude` で関係 prose の差分を出し `confirmInterludeReflection` で反映
- **発見キャラ**: レビューの `newCharacters` 承認 → `queueCharacterDrafts`（既知の名前・`NARRATION_NAMES`・待機中同名は弾く）→ `CharacterDraftModal` が起案 → `addDiscoveredCharacter`（ライブラリの通常キャラ＋`characterIds` へ追加）
- **画像**: `startImageJob` → 直列生成 → `selecting`（自動採用しない）→ `applyImageJobResult`（挿絵は `Scene.illustrations`＋`sessionImageLogs`、アバターは `avatar.imageId`。旧画像は参照を外すだけ）。回収は `gcUnusedImages`（使用中集合＝`collectUsedImageIds`）
- **書き出し**: `StoryExportModal`（plain/markdown/挿絵つき/共有カード画像・分岐時点指定可）。キャラ・世界・カセットは PNG カード、全データは JSON バンドル（画像同梱可）。取り込みは `importAnyFile` に一本化
- **初回**: `FirstRunWizard`（OpenRouter で始める=おすすめ・開いた時点で選択済み・OAuth または鍵貼り付け・**モデルは選ばせず `RECOMMENDED_MODELS[0]`（`deepseek/deepseek-v4-flash`）で始め、「モデル: 名前［変更する］」と「あとから変更できます」の一文だけ出す。失敗時は「変更する」から選び直し（自動フォールバックしない）**／ほかの接続先を使う=ローカル LLM と OpenAI 互換の API。Base URL・キー（ローカル宛は不要）・モデル名。無料枠の Gemini は出さない。`決定記録.md` §10 の 2026-11-14 の見直し）→ 接続テスト → `defaultModelRef` 設定 → 最後に「サンプルの物語を開く」（`openStarterStory`。「完了」と同義で行き先が1つ増えるだけ）。閉じても `Provider` 未設定なら生成時に案内。**ブラウザ版はウィザードを閉じたあと1回だけ** `WebStorageNotice`（保存先・消える条件・書き出し。`storageNoticeSeen`）
- **ブラウザ承認（OAuth）**: Tauri はその場で鍵が返る。**Web はページごと OpenRouter へ移動し、`?code=` 付きで戻ってくる**——App が起動時に `pendingOAuthRedirect` を見て交換し、接続先へ鍵を入れてからウィザードを開き直す（開いた画面が `settings` なら通知だけ）。**接続先の判定より先に**この処理を通す（先にウィザードが開くと、承認したのに手入力の画面へ着地する）
- **一行から始める**: `kickoffStory(premise, signal)` が既定モデルへ**1呼び出し**（`KICKOFF_SCHEMA`）→ `normalizeKickoff` で `World`1・`Character`3〜5人（受け側は1〜5人で許容。先頭が中心人物・タグ「起案」。ロアは**キーワード発火だけ**＝`alwaysOn` は常に false・keys の無い項目は捨てる。`決定記録.md` §14）→ `startPresetPatch` でセッションへ流し込んで開く。**生成は始めない**——`nav.startKickoff` が起案を走らせ（画面を離れても続く。止めるのは `stopKickoff`）、終わると App が `SessionEditor` を案内つきで開き、人が直して「保存」してから始める。起案できなくても空のセッションは作る（理由は設定画面の冒頭に出す）。中止されたときだけ何も作らない
- **起案を相談して直す**: 書き始める前で、素材がこの物語だけの起案のとき（`canReviseKickoff`）、`SessionEditor` の先頭に「下書き」（`KickoffTalk.tsx`）が出る。1つの注文＝`reviseKickoff` の1呼び出しで下書き全体を返させ、その場で素材と物語へ書く（設定画面の未保存の手直しも土台にする）。返事に `reply`（変えた所と質問）が付く。「ひとつ前に戻す」＝`restoreKickoff`（画面を閉じるまで）。外れた人物はキャラクターの一覧に残す。読めない・途中で切れた返事では下書きを変えない
- **既定コンテンツ**: 素材が空の初回起動で `seedStarterContent` が `src/starter/` をライブラリへ入れ、開始状態のセッションを1本作って開く。**自動投入は1回きり**（`starterSeeded`）＝消した人へ勝手に戻さない。入れ直しは Library の「サンプルを追加し直す」（素材は固定 id へ上書き＝増えない・セッションだけ1本増える）。Play の空状態は素材が無ければサンプルへ、あれば `SessionEditor` へ送る（物語の導線は1本）
- **起動時**: hydration 後に `hydrateProviderSecrets`・`cleanupOrphanCheckpoints`・`backfillImageLogs`・`seedStarterContent`（初回のみ）

## 描画の購読（P2b）

`set()` 1回＝ストリーミングの1チャンク。**そのとき描き直るコンポーネントを最小にする**のがここの規約。

| 使うもの（`store.ts`） | いつ |
|---|---|
| `useStore((st) => st.x)` | 状態を1つ読む（既定。これで足りるなら他は使わない） |
| `storeActions()` | アクションを取る。**購読しない**（アクションは生成時に固定され差し替わらない）。ここから状態を読まない |
| `useShallowStore(sel)` | 複数スライスをまとめて読む（返り値を1段だけ浅く比べる） |
| `useListStore(sel)` | 一覧用に**プリミティブだけの小さな行オブジェクトの配列**を読む（Sidebar のセッション一覧） |
| `useSessionExceptBody(id)` | **本文を読まない**購読でセッション1件を読む（状況・分岐・挿絵のパネル）。`messages`／`updatedAt` の変化では同じ参照を返す |

- 本文の描画は `ChatPanel.tsx` の `ChatPanelBody` → `reader/StoryBody.tsx` の `SceneBlock`（memo）→ `SceneContent` → `MessageRow`（memo）。`ChatPanelBody` が `sceneId → messages` の対応表を1回の走査で作り、**内容の変わらないシーンは前回の配列をそのまま返す**（参照が変われば memo が全滅する）
- `SessionMeta`（`reader/StoryBody.tsx`）＝本文以外のセッションのスライス。`MessageActions` ＝操作をまとめた参照固定のオブジェクト。どちらも `useMemo` で作って配る
- `StoryPanel`・`ActivityIndicator`・`InterludePanel` は `memo`。props に `Session` を入れると全部無効になる
- 実測（30シーン・600発言・40チャンク1回）: 全体の再描画 App 44→0／Sidebar 44→1／右ドック 44→0／幕間 1320→60 回（P9 より前の画面での値）

## 規約・落とし穴

**プロンプト**
- `buildSystemPrompt` に毎ターン変わる値を足さない。ターンごとに変えたいものは深さ3（素材・拘束）か深さ0（今すぐ効かせる短い指示）へ
- `selectRawScenes` を呼んでよいのは `beginScene` だけ
- `pending`（予定）を本編プロンプトに渡さない（裏方の結末の提案には渡す）。`now` は system、突き合わせ済みの一文は深さ0
- `buildMessages` の履歴からマークアップを剥がさない。`plainTextOf` は裏方文脈・ラベルだけ（レビュー transcript／チェックポイントラベル／挿絵起案／選択肢の直近本文）
- 新しく「本文を読む処理」を足したら、`kind:'directive'` とマーカーを落とすか判断する（迷ったら落とす。例外は文字数カウント）
- 迎合対策の文面を強くしない（実測で効かなかった。`決定記録.md` §3）

**データ**
- 画像 id を持つフィールドを増やしたら `sessionImageIds`／`collectUsedImageIds`／`collectCardImages` に追加する（入れ忘れ＝GC で使用中画像が消える）
- 画像の即時 `deleteImage` を書かない（参照除去＋GC）
- `restoreCheckpoint` の passthrough を増やすときは「本文・進行と結合しているか」で判定。迷ったらスナップショット側
- 分岐の自動削除は `subtreeHasProtection` を通す。`recordCheckpoint` 内では剪定しない
- store 直管理のフィールド（`avatar.imageId` 等）を draft 全置換の保存で上書きしない

- **`streamChat` を新しく呼ぶときは `maxTokens` を直書きせず `...callTuningFor(kind, 上限, provider, model)` を渡す。** 推論するモデルは推論トークンも `max_tokens` に数えられ、固定の上限だと JSON が途中で切れる（実測: DeepSeek V4 Flash の起案は上限 6000 で 4/4 失敗。`決定記録.md` §12）。`temperature`／`reasoning` は `supported_parameters` に無ければ送らない（`require_parameters` で 404 になる）

**UI**（P9 で作り直した形。決めた経緯は `docs/計画_レビュー対応.md` の P9）
- **常設のナビを置かない。** 操作は本文の末尾の「次の一手」と「何をしますか」（`lib/commands.ts` の `buildCommands`。PC は Ctrl+K で重ねて開き、モバイルは行き先 `menu` のページ）。新しい操作は `buildCommands` へ足し、テストも足す
- **行き先は store の `view`（＋`activeId`）**。`lib/nav.ts` が変化をブラウザの履歴に積み、戻る操作で戻す（URL は変えない・ルーターは入れない）。画面の中のページ（表示と設定の項目）は `useOverlays.subPage` で同じく履歴に積む。行き先を足すときは `store.ts` の `View` と `App.tsx` の出し分けを直す
- **幅 767px 以下はモバイル**（`useIsMobile`／`isMobileWidth`。縦向きのスマートフォン専用の別レイアウトで、PC の縮小ではない）。モバイルは読む・進めるに絞る（素材の編集は見る・少し直すまで）
- **ページの上端**: PC は現在地（`.reader-crumb`＝デルシア / 画面名）＋右に `ActivityIndicator`・`CommandButton`、モバイルは戻る（`goBack`）＋題（`.review-head-title`）。重ねて開くもの（PC の何をしますか・画像生成ジョブ・はじめての起動・白紙から作った直後の物語の設定）は App が描く＝画面が移っても消えない
- **色は `tokens.css` の9つ**（`--bg`・`--ink`・`--sub`・`--line`・`--edge`・`--accent`・`--tint`・`--on-accent`・`--danger`）と意味の色（`--ok`・`--warn`・`--star`・`--badge-*`・`--graph-lane-*`）だけで書く。色を直書きしない（例外は人物ごとの色のように**データが持つ色**）。用意した5種×明暗と利用者が作る色の全部で読めるように: 補助の文字は `--sub`、入力欄の枠は `--edge`（`--line` は 3:1 に届かない飾りの線）、アクセントの上の文字は `--on-accent`。墨はアクセントが文字と同じ色なので、リンクは色だけに頼らない
- **形の値**: 角丸は `--r-input`(10)・`--r-card`(12)・`--r-card-lg`(14)・`--r-panel`(16)・`--r-pill`、文字は `--fs-12`〜`--fs-26`、余白は `--sp-1`〜`--sp-6`、押せる所は `--tap`(44px) 以上
- **書体**: 画面の文字は M PLUS 2（`--font-ui`）、物語の本文だけが `--font-prose`（表示の「本文の書体」）。本文用の書体は選んだときに `lib/proseFonts.ts` が読む
- 画面の CSS は画面ごとのファイル（`reader.css`・`library.css`・`settings.css`）。重ねて開く画面の共通は `panels.css` の `.modal`（PC は真ん中・モバイルは全画面、`.modal-dialog` だけモバイルで下から）
- モーダルは `ModalShell`。ネイティブ `confirm`/`prompt` 禁止（`appConfirm`/`appPrompt`/`appChoices`）
- `scrollableBody` のモーダル（`SessionEditor` 等）は **`modal-body` が flex 行**。中身を足すときは左ナビ＋右パネルの**内側**へ入れる（手前に兄弟として置くと横並びの1項目になり、本体が右へ押し出される）
- カンマ区切り入力は `CsvInput`、必須の数値欄は `NumberInput`
- アイコンは `icons.tsx` の SVG。絵文字・文字記号（★⑂✕）を UI に使わない（ユーザーが「安っぽい・意味不明」と明言）。アイコン単独は ×/⋯/✎ 等の普遍記号＋tooltip のみ
- 用語: 画面では「物語」「章」と書く（型・store の名前は `Session`・`Scene` のまま。AI へのプロンプトの中の言葉は別）。素材は「キャラクター」（「キャラ」不可）・物語に出る人は「登場人物」・作成ボタンは「＋ 〜を作る」の動詞形・設定のページは「表示と設定」・内部 ID（`openrouter/auto` 等）を UI に出さない
- 長い説明文は `HelpDetails`（要点1文＋折りたたみ）。見出し直下に段落を並べない
- 章の見出しは「本文か要約があるとき」だけ出す
- 章を閉じるページ（行き先 `review`）はまとめが始まった瞬間に App が移す。`sceneReview.sessionId === activeId` のときだけ中身を出す
- `ZoomOverlay` はポータル描画を維持。サムネイルの img ルールは直下セレクタで書く
- **`useStore()` をセレクタ無しで丸ごと購読しない。** 丸ごと購読すると `set()` 1回（＝ストリーミングの1チャンク）ごとに無関係なコンポーネントまで描き直る。使い分けは `store.ts` の購読ヘルパ節を見る
- **本文を描くコンポーネントへ `Session` を丸ごと渡さない。** `messages` が毎チャンク変わるので `React.memo` が全部外れる。渡すのは `SessionMeta`（本文以外のスライス）と、そのメッセージ・シーン自身

**プラットフォーム**
- `<a download>` は Tauri で動かない。ファイル DL は `io.ts` 経由
- `capabilities/default.json` の http スコープはポート成分 `:*` を省略しない
- 画像生成の定型タグ・画風の結合は `generateImage` の1箇所。`promptStyle==='natural'` では結合しない
- コストは円換算しない（画像も、セッション累計＝`formatSessionUsage` も。提供元の課金単位のまま出す）
- ComfyUI のワークフローは「プレースホルダがあれば手動置換・無ければ自動検出」の排他
- **Web 版は静的ホスティングに置く前提**（P5）。`base` は相対（`vite.config.ts`。Tauri ビルドだけ `/`）＝ドメイン直下でもサブパスでも同じ成果物が動く。`index.html`・`manifest.webmanifest`・`sw.js` の中のパスも**すべて相対**で書く（絶対パスを1つ混ぜるとサブパス配信で壊れる）
- **Service Worker（`public/sw.js`）が触るのは同一オリジンの GET だけ。** API（別オリジン）は素通し。ビルド成果物の一覧とキャッシュ名は `vite.config.ts` の `swAssets` が `dist/sw.js` へ差し込む（`public/` はバンドラを通らないので出力後に書き換える。**Tauri ビルドでは差し込まず `sw.js` ごと落とす**）。**初回訪問は SW が効く前に読み込みが終わる**ので、install で成果物を先に取っておかないとオフラインで白画面になる
- **CSP の出所は2つだけ**。Tauri 版＝`src-tauri/tauri.conf.json` の `app.security.csp`（Tauri がヘッダで注入）、Web 版＝`index.html` の `<!--CSP-->` を `vite.config.ts` が meta へ差し替える（Tauri ビルドでは消す＝二重に掛けない）。dev だけ `ws://localhost:5173` と `script-src 'unsafe-inline'`（Vite の HMR と react-refresh のプリアンブル）を足す。`frame-ancestors` は meta では無視されるので入れない。外部から読むリソース（画像・フォント・スクリプト）を足すときは両方を直す

## 既知の問題（2026-09-13 のレビューで確定。対処は計画書）

- lint 無し・CI 無し（テストは P2a で導入済み）
- カセットは開始状態のセッションを内包したまま軽い状態に残る。長い物語からカセットを作ると、そのぶんが毎 `set()` の直列化に乗る（20セッション×150発言の実測で、カセット無し 0.04ms／150発言ぶんを内包したカセット1本で 0.92ms）
- 一行からの起案（P4）の実モデルでの実測は3本だけ（2026-11・`docs/レビュー_物語の質_2026-11.md` §1.7。指示を足す前の文面）: 人数と「名前に空白を入れない」は守られた／人物欄の固有名詞の禁止は3/3で破られた／スキーマ強制なしの経路では world の欄が丸ごと欠けた回が1/3。指示を足した後は2本（1テーマ・スキーマ強制・`決定記録.md` §19）: 5人・world の欄は揃い、人物欄に他の人物の名前がある人物が2・1人、導入文は706・800字
- Tauri 側の `data/sessions/`（P2c）と CSP（P2a）は**実機で未検証**（Windows と Rust が要る）。次に `tauri:dev` を回せるときに [`docs/開発環境と配布.md`](docs/開発環境と配布.md) §4 を一巡させる
- 中核主張「状態機械があると長編でも素のチャットより読める」は**未検証**。道具（`scripts/baseline.mjs`・`docs/実験_対照読み比べ.md`）は P6 で用意済みだが、人に読ませて判定する工程は保留（`決定記録.md` §21）。結果が出るまで README・公開文にこの主張を書かない
- Web 版は `https://delusia.tokatokage.com/`（Cloudflare Pages の直接アップロード・2026-10-22 公開）。公開 URL で PWA・データ保持・実キー生成（OpenRouter の OAuth と手動キー・Gemini）まで確認済み。**`main` に push しても自動では反映されない**——再配置の手順は [`docs/開発環境と配布.md`](docs/開発環境と配布.md) §2b

## ドキュメント

| 文書 | 役割 |
|---|---|
| [`docs/計画_レビュー対応.md`](docs/計画_レビュー対応.md) | **進行中の計画。** 各フェーズを独立したセッションで進める前提の手順書 |
| [`docs/決定記録.md`](docs/決定記録.md) | 決めたこと・却下したことの一覧。新しい案の前に読む |
| [`docs/要件定義書.md`](docs/要件定義書.md) | 利用者視点の現行機能（実装非依存） |
| [`docs/開発環境と配布.md`](docs/開発環境と配布.md) | 初回準備・配布ビルド・インストーラ検証・Tauri 手動チェック |
| [`docs/設計_物語の簡素化.md`](docs/設計_物語の簡素化.md) | 現行の物語機構（読者モデル・時間と予定・幕間）の設計理由 |
| [`docs/設計_プロンプト構造とキャッシュ.md`](docs/設計_プロンプト構造とキャッシュ.md) | 3層構造とキャッシュの設計理由（実装済み。現状の正はこのファイル） |
| [`docs/設計_入力の二分化とローカルLLM案内.md`](docs/設計_入力の二分化とローカルLLM案内.md) | `kind:'directive'` の設計理由 |
| [`docs/計測_時間と予定.md`](docs/計測_時間と予定.md)／[`docs/計測_別視点の幕間.md`](docs/計測_別視点の幕間.md) | 現行設計を決めた実測 |
| [`docs/実験_対照読み比べ.md`](docs/実験_対照読み比べ.md) | 中核主張（状態機械があると長編でも読める）を人に読ませて確かめる手順・質問票・判定基準。対照側は `scripts/baseline.mjs` |
| [`docs/カセット作成ガイド_AI用.md`](docs/カセット作成ガイド_AI用.md) | カセット JSON を書くためのガイド（利用者・AI 向け） |
| [`docs/ガイド_ローカルLLMで動かす.md`](docs/ガイド_ローカルLLMで動かす.md) | Ollama / LM Studio 接続ガイド（利用者向け） |
| [`docs/環境音_音源調達リスト.md`](docs/環境音_音源調達リスト.md) | **撤去済み**環境音の、過去の同梱音源の出所とライセンス記録（消さない） |
| `docs/archive/` | 完了・撤去済みの設計書。**リンクを辿るとき以外は読まない** |

## コード中のコメントに残るタグ

コメントの `（FB7-E）` のような印は、その変更を入れた設計書の項目名。文書は archive か削除済みなので**辿らなくてよい**。意味だけ: `Fn`=物語の簡素化のフェーズ／`PC*`=プロンプト構造とキャッシュ／`IN1`=入力の二分化／`Rn`=公開前実装（R1 版番・R2 カード検証・R3 資格情報・R4 OAuth・R5 ウィザード・R10 書き出し）／`In`=画像生成の簡易化／`AMn`=環境音ピン（撤去済み）／`Tn`=Tauri 化／`CSn`=登場制御／`FBn-X`=フィードバック反映 n／`Gn`・`CGn`・`En`・`Wn`・`Pn`・`Vn`・`Bn`・`Cn`・`Qn`・`STn`・`UI-n`=旧フェーズ名。

## 進め方（メンテナの方針）

- 大きめの要望は「機能検討（設計提案＋選択式質問）→合意→実装→検証→要約報告」
- 1ターンで作りすぎない。大改修はフェーズ分割し、各フェーズを検証可能にする
- 実装に触れない要件定義書が欲しいことがある（`docs/要件定義書.md`）
- 見た目の確認は AI が行い、報告は「確認した」の形で
- 作業機で使える CLI の一覧はローカルの `docs/環境_ローカルツール_AI用.md`（git 管理外）
