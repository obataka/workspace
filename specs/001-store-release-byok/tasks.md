# Tasks: Chrome ウェブストア無料版の公開準備と BYOK エンジン移行

**Input**: Design documents from `specs/001-store-release-byok/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/interfaces.md, quickstart.md

**Tests**: **テストは必須である（TDD）。** 各コードタスクは「テストを先に書き、落ちるのを見てから実装する」。文書だけのタスク（T007・T008・T019）は、完了条件に書いた項目の有無で判定する。

**Organization**: ストーリーごとにまとめる。パスはすべて `youtube-summary-ext/` からの相対。各タスクの完了は `cd youtube-summary-ext && node .claude/verify.mjs` が exit 0 であること＋タスクごとにコミット。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 並行して進められる（別ファイル・未完了タスクへの依存なし）
- **[Story]**: US1 = 掲載準備、US2 = BYOK 移行（spec の User Story 1・2）

---

## Phase 1: Setup

- [x] T001 前提: 介入ポイント1で承認された時点の `specs/001-store-release-byok/`・`.specify/feature.json` が `main` にコミット済みであること（このコミットが「承認された設計の SHA」。未コミットなら承認後にコミットしてから始める）。`main` から専用ブランチ `001-store-release-byok` を切り、起点 SHA と承認された設計の SHA を `youtube-summary-ext/plan/DECISIONS.md` の索引と新しい節へ記録する（`rules/planning.md` §1-2・§3）。完了条件: `git log --oneline -1` の SHA が DECISIONS.md に在る

Phase 2（Foundational）は無い（両ストーリーとも既存の verify・テスト基盤をそのまま使う）。

---

## Phase 3: User Story 1 - 掲載準備（多言語の表示・アイコン・プライバシーポリシー・掲載文） (Priority: P1) 🎯 MVP

**Goal**: 英語を既定とする2言語の表示と、ストア掲載の提出物一式を揃える（FR-001〜007）

**Independent Test**: Chrome の表示言語を英語／日本語にして読み込み、管理画面・右クリックメニュー・小窓の文言がその言語で出る。`PRIVACY.md`・`store/`・`icons/` が揃う（quickstart S1-1〜S1-3）

**プロファイル**:

**無人**:

計画 7 タスク（T002〜T008）。実施が 10 を超えたら区切って報告する（`workflow.md` §3-2）。

### Implementation for User Story 1（各タスク内でテスト先行）

- [x] T002 [US1] TDD: `test/i18n-locales.test.js` を先に書いて落ちるのを見てから、`_locales/en/messages.json` と `_locales/ja/messages.json` を作る（contracts C6 のうち US1 で使うキー: `extName`・`extDescription`・`menuSummarize`・`overlay*`・既存のエラー文）。INV-US1-01・02 を固定。FR-001・002
- [x] T003 [US1] TDD: `src/content/i18n.js`（クラシック。`globalThis.__ytSummary.t(key, subs)`）を作り、`manifest.json` の YouTube 用 `content_scripts` の先頭に追加する。`test-support/load-classic.js` に `chrome.i18n.getMessage` の差し替えを足し、`test/content-scripts-load.test.js` の期待する読み込み順を更新する。INV-US1-06・07 を固定。FR-002
- [x] T004 [US1] TDD: `test/no-hardcoded-text.test.js`（INV-US1-03）を先に書き、画面に出る日本語の文字列を `t()` / `chrome.i18n.getMessage` に置き換える。対象: `src/content/overlay.js`（状態表示・見出し・ボタン）・`src/content/player-menu.js`（項目名）・`src/background/service-worker.js`（メニュー名・エラー文）・`src/background/queue.js`（時間切れの文）・`src/shared/overlay-state.js`（既定のエラー文があれば）。検査の対象外: `src/shared/prompt.js`（日本語の指示文は意図したもの）、`console.*` の引数（開発者向け）、US2 の T017 で削除する `src/background/engines/gemini-tab.js`・`src/content/gemini-driver.js`。既存テストが日本語の文言を照合している箇所は、文言キーの照合へ直す（件数は減らさない）。FR-002
- [x] T005 [US1] TDD: `test/icons.test.js`（INV-US1-05）を先に書き、`tools/make-icons.mjs`（Node 標準の `zlib` だけで PNG を書き出す。research R9 の図案）を作って `icons/icon16.png`・`icon32.png`・`icon48.png`・`icon128.png` を生成してコミットする。FR-003
- [x] T006 [US1] TDD: `test/manifest.test.js` に INV-US1-04 を先に書き、`manifest.json` の `name`・`description` を `__MSG_extName__`・`__MSG_extDescription__` に、`default_locale: "en"`、`icons` を追加する（権限・version は US2 の T017 で変える）。FR-001・003・007
- [x] T007 [P] [US1] `PRIVACY.md` を英語・日本語の2節で書く。完了条件: FR-004 の項目（扱うデータ／端末内保存／送信先は Gemini API のみ／開発者のサーバーへ送らない／無料枠では Google の改善に使われうる・人の確認がありうる旨と Gemini API 追加利用規約へのリンク（research R11）／広告・解析・第三者提供なし／問い合わせは `https://github.com/obataka/workspace/issues`）がすべて在り、「個人用」の表記が無い。FR-004・007
- [x] T008 [P] [US1] `store/listing.en.md`・`store/listing.ja.md`・`store/screenshots.md` を書く。完了条件: 短い説明（132 文字以内）・詳しい説明・使い方・API キーが必要なことと取得方法・単一用途の説明・各権限の理由（`contextMenus`・`storage`・2つのホスト）が両言語に在る。スクリーンショットの案内に枚数・サイズ（1280×800 または 640×400）・撮る場面・個人情報の注意が在る。FR-005・006・007

**初物**: なし（言語・ランタイム・ビルド環境は既存のまま。クラウドリソース・デプロイなし）

#### 固定すべき不変条件（User Story 1）

- [ ] `INV-US1-01` `_locales/en` と `_locales/ja` の `messages.json` が、同じキー集合を持つこと
- [ ] `INV-US1-02` `src/` と `manifest.json` が参照する文言キー（`t("…")`・`getMessage("…")`・`__MSG_…__`・`data-i18n="…"`）が、すべて `_locales/en` に在ること
- [ ] `INV-US1-03` `src/` の JS・HTML の文字列リテラルとテキストに、日本語の文字（ひらがな・カタカナ・漢字）が含まれないこと（除外: コメント、`console.*` の引数、`src/shared/prompt.js`、削除予定の `gemini-tab.js`・`gemini-driver.js`。除外の一覧はテストの中で1か所に持つ）
- [ ] `INV-US1-04` `manifest.json` の `name`・`description` が `__MSG_` 参照で、`default_locale` が `"en"` であり、`extDescription` が en・ja とも132文字以内であること（Chrome の manifest の説明文の上限。読み込み失敗の再現は未確認）
- [ ] `INV-US1-05` `manifest.json` の `icons` が 16・32・48・128 を指し、各ファイルが実在する PNG で、その寸法を持つこと
- [ ] `INV-US1-06` YouTube 用の `content_scripts` で、`i18n.js` が `t()` を使うどのスクリプトよりも先に読み込まれること
- [ ] `INV-US1-07` `t()` が、辞書に無いキーに対して空文字ではなくキー名を返すこと（訳の漏れが画面で見える）

**Checkpoint**: 表示言語の切り替えで全文言が切り替わり、提出物が揃う（要約方式はまだ個人版のまま）

---

## Phase 4: User Story 2 - BYOK（利用者の Gemini API キー）で要約する (Priority: P1)

**Goal**: 要約方式を Gemini API（`gemini-3.5-flash-lite`。当初は `gemini-4-hydrogen`、動画 URL を `file_data` で渡す）へ置き換え、設定ページ・未設定時の案内・失敗の分類・権限の削減を行う（FR-008〜020）

**Independent Test**: 設定ページでキーを保存・テストし、右クリックから要約が出る。未設定・無効キー・上限超過で原因とボタンが出る（quickstart Q1〜Q6）。自動テストは `fetch` を模擬する

**プロファイル**:

**無人**:

計画 11 タスク（T009〜T019）。実施が 16 を超えたら区切って報告する。

### Implementation for User Story 2（各タスク内でテスト先行）

- [x] T009 [P] [US2] TDD: `test/settings.test.js` を先に書き、`src/shared/settings.js`（保存先を引数で受ける `createSettings(storage, getUILanguage)`。`getApiKey`・`setApiKey`・`clearApiKey`・`getSummaryLanguage`・`setSummaryLanguage`）を作る。data-model.md の「利用者設定」。INV-US2-01・02。FR-008・015
- [x] T010 [P] [US2] TDD: `test/api-error.test.js` を先に書き、`src/background/engines/api-error.js`（`classifyHttpError(status, bodyText)`・`classifyFetchError(error)`）を作る。research R3 の表のとおり。INV-US2-03。FR-014
- [x] T011 [P] [US2] TDD: `test/prompt-language.test.js` を先に書き、`src/shared/prompt.js` の `buildPrompt(videoUrl, language = "ja")` に英語の指示文を足す（区切りは両言語とも「【詳細】」。research R7）。既存の `test/prompt-parse.test.js` は変えずに通ること。INV-US2-09。FR-015
- [x] T012 [US2] TDD: `test/gemini-api.test.js`（`fetch` を模擬）を先に書き、`src/background/engines/gemini-api.js`（`summarize`・`testKey`。contracts C1・C2、モデルは定数1か所）を作り、`src/background/engines/engine.js` の契約の説明を更新する。T010 に依存。INV-US2-04〜08。FR-009・011・012・014・019
- [x] T013 [P] [US2] TDD: `test/keep-alive.test.js` を先に書き、`src/background/keep-alive.js`（`withKeepAlive(fn, {intervalMs, ping})`。research R5）を作る。INV-US2-10
- [x] T014 [US2] TDD: `test/overlay-state.test.js` に追記してから、`src/shared/overlay-state.js` の `error` に `code`・`action` を持たせ、`src/content/overlay.js` に「設定を開く」ボタン（`action === "open-options"` のときだけ）、`src/content/youtube.js` に `{type:"open-options"}` の送信を足す。文言は `_locales` に追記。INV-US2-11。FR-013
- [x] T015 [US2] TDD: `test/error-display.test.js`・`test/summary-flow.test.js` を先に書き、`src/background/error-display.js`（contracts C4 の code → 文言キー・action）と `src/background/summary-flow.js`（`createSummaryFlow({settings, cache, queue, engine, send, t})`。plan「主な処理の流れ」1・2）を作る。T009・T012・T013・T014 に依存。INV-US2-11〜13・17〜19。FR-012〜015・018・019
- [x] T016 [US2] `src/background/service-worker.js` を `summary-flow.js` に配線し直す（エンジンを `gemini-api.js` に、キャッシュ・キューは既存を流用、`{type:"open-options"}` を既存の `summarize` と同じ送り手検証で受けて `chrome.runtime.openOptionsPage()`）。TDD: `test/manifest.test.js` に INV-US2-15 の `src/` 側の検査（`src/` が旧エンジン2ファイルを参照しない）を先に書き、配線の変更で `service-worker.js` からの参照が消えて緑になるのを見る（manifest 側の検査は T017 で足す）。FR-011・013・018
- [x] T017 [US2] TDD: `test/manifest.test.js` に INV-US2-14 と INV-US2-15 の manifest 側の検査を先に書き、`src/background/engines/gemini-tab.js`・`src/content/gemini-driver.js` を削除し、`manifest.json` の `permissions` を `["contextMenus","storage"]`、`host_permissions` を2つに、gemini.google.com の `content_scripts` を削除、`options_page` を追加、`version` を `1.0.0` にする（contracts C7・research R8）。FR-016・017
- [x] T018 [US2] TDD: `test/options-page.test.js`（静的検査）を先に書き、`src/options/options.html`・`src/options/options.js` を作る（キーの入力〔既定は伏せ字〕・保存・削除・テスト〔`testKey`、結果4種の表示〕・出力言語の選択・3ステップの案内と Google AI Studio へのリンク `https://aistudio.google.com/apikey`）。文言は `data-i18n` で流し込む。INV-US2-16。FR-008〜010・015・019
- [x] T019 [US2] `README.md` を公開版の内容（BYOK の設定手順・権限・PRIVACY.md と store/ への案内。個人版の Gemini 画面操作の記述を削除）へ書き換える。完了条件: README に gemini.google.com・「個人用」の記述が無く、設定手順が quickstart Q2〜Q3 と一致する。FR-007

**初物**: 1つ ─ 初めての外部 API（Gemini API）との疎通確認（quickstart Q2b〜Q4。モデルの無料枠・無効キーのステータス・英語の区切りが、そこで初めて判明する）

#### 固定すべき不変条件（User Story 2）

- [ ] `INV-US2-01` `settings` が、API キーの前後の空白を除いて保存し、空白だけのキーは保存せず削除として扱うこと
- [ ] `INV-US2-02` `settings` の出力言語が、未設定または想定外の値のとき、UI 言語が `ja` で始まれば `ja`、それ以外は `en` になること
- [ ] `INV-US2-03` `api-error` が、research R3 の表のとおりに分類すること（401／400＋キーの文言 → `INVALID_KEY`、403 → `KEY_DENIED`、429 → `QUOTA`、他の 400・404 → `VIDEO_UNSUPPORTED`、500・502・503・504 → `UNAVAILABLE`、その他・通信例外 → `NETWORK`）
- [ ] `INV-US2-04` `gemini-api` の要求が、contracts C2 の URL（モデルは定数 `MODEL`＝`gemini-3.5-flash-lite`）・メソッド・本文の形を持ち、`file_uri` が受け取った `videoUrl` そのものであること
- [ ] `INV-US2-05` `gemini-api` が、API キーを `x-goog-api-key` ヘッダにだけ載せ、URL に含めないこと
- [ ] `INV-US2-06` `gemini-api` が、`timeoutMs` を過ぎた要求を中断し `TIMEOUT` を投げること
- [ ] `INV-US2-07` `gemini-api` が投げるエラーの文に、API キーの文字列が含まれないこと
- [ ] `INV-US2-08` `gemini-api` が、候補もテキストも無い 200 の応答を `VIDEO_UNSUPPORTED` とし、`testKey` は動画を含まない要求を送ること
- [ ] `INV-US2-09` `buildPrompt` が、`"en"` で英語の指示を、既定（`"ja"`）で従来と同じ指示を返し、どちらも「【詳細】」の区切りを指示すること
- [ ] `INV-US2-10` `withKeepAlive` が、処理中だけ定期の呼び出しを行い、成功・失敗のどちらで終わっても止めること
- [ ] `INV-US2-11` 小窓の `error` 状態が `code` と `action` を保持し、`action` が `open-options` になるのは `NO_API_KEY`・`INVALID_KEY`・`KEY_DENIED` のときだけであること
- [ ] `INV-US2-12` `summary-flow` が、API キーが未設定のときエンジンを一度も呼ばずに `NO_API_KEY` を送ること
- [ ] `INV-US2-13` `summary-flow` のキャッシュとキューのキーが出力言語を含み、別の言語の保存結果を返さないこと。失敗の結果を保存しないこと
- [ ] `INV-US2-17` `summary-flow` がエンジンへ渡す URL が、動画 ID から組み立て直した `https://www.youtube.com/watch?v=<id>` であること（受け取った URL の付加パラメータを渡さない）
- [ ] `INV-US2-18` `summary-flow` が設定（キー・出力言語）を要約1件ごとに読み、実行中にキーを変えても進行中の要約はそれまでの値で終わり、次の要約から新しい値を使うこと
- [ ] `INV-US2-19` `summary-flow` が `console` へ出す値と小窓へ送る文に、API キーの文字列が含まれないこと
- [ ] `INV-US2-14` `manifest.json` の `host_permissions` がちょうど YouTube と Gemini API の2つで、`permissions` がちょうど `contextMenus`・`storage` であり、gemini.google.com がどこにも現れないこと
- [ ] `INV-US2-15` `manifest.json` と `src/` が、削除した `gemini-tab.js`・`gemini-driver.js` を参照しないこと
- [ ] `INV-US2-16` 設定ページが、キー入力欄（`type="password"`）・保存・削除・テストのボタン・出力言語の選択・Google AI Studio へのリンクを持ち、文言をすべて `data-i18n` で引くこと

**Checkpoint**: verify が通り、quickstart Q1〜Q6 を利用者が確かめられる状態

---

## Phase 5: Polish

- [ ] T020 ストーリーの終わりに quickstart.md の「手動」を利用者へ依頼し、結果（無効キーのステータス・Hydrogen の無料枠での可否・英語の区切り）を `research.md` R1・R3・R7 の「未確認」に追記する。Hydrogen が使えなければ `gemini-api.js` の定数を `gemini-3.5-flash-lite` に替えてコミットする

---

## 着手前の机上確認（`~/.claude/rules/workflow.md` §2-8）

- [x] **タスクの実行順が成立する** ─ T001 → US1（T002 辞書 → T003 `t()` → T004 置き換え〔辞書と `t()` が前提〕→ T005 アイコン → T006 manifest〔アイコンと辞書が前提〕→ T007/T008 文書）→ US2（T009〜T011・T013 は独立 → T012〔T010 が前提〕→ T014 → T015〔T009・T012・T013・T014 が前提〕→ T016〔T015 が前提〕→ T017〔T016 で旧エンジンの import が消えてから削除〕→ T018 → T019）→ T020
- [x] **どのタスクからも参照されていない受入基準（FR等）が無い** ─ FR-001(T002,T006) / 002(T002,T003,T004) / 003(T005,T006) / 004(T007) / 005(T008) / 006(T008) / 007(T006,T007,T008,T019) / 008(T009,T018) / 009(T012,T018) / 010(T018) / 011(T012,T016) / 012(T012,T015) / 013(T014,T015,T016) / 014(T010,T012,T015) / 015(T009,T011,T015,T018) / 016(T017) / 017(T017) / 018(T015,T016) / 019(T012,T018) / 020（全コードタスクの TDD と verify）
- [x] **各ストーリーに「初物」の行がある**
- [x] **各ストーリーに不変条件の一覧がある**

---

## Dependencies & Execution Order

- **Setup (T001)** → **US1** → **US2** → **Polish (T020)**。US2 は US1 の `_locales`・`t()`・`test/manifest.test.js` に追記するため、US1 の後に順に走らせる（無人で順次）
- ストーリー内の依存は上の「机上確認」の線のとおり

### Parallel Opportunities

- US1: T007・T008（文書。コードと独立）
- US2: T009・T010・T011・T013（別ファイル・相互依存なし）
- ただし `workflow.md` §4-1 の方針で、実装は原則メインでインラインに順に行う。並列のサブエージェントは使わない想定

## Parallel Example: User Story 2

```text
Task: "T009 settings.js と test/settings.test.js"
Task: "T010 api-error.js と test/api-error.test.js"
Task: "T011 prompt.js の言語引数と test/prompt-language.test.js"
Task: "T013 keep-alive.js と test/keep-alive.test.js"
```

## Implementation Strategy

1. T001 → US1 を完了 → ストーリーの検収（`story-review`、プロファイルは上の欄。空欄ならリポジトリ既定 Solo）
2. US2 を完了 → 検収 → T020（利用者の手動確認）
3. ストアへの提出は範囲外（利用者が `store/` を使って行う）

## Notes

- 既存の 52 件のテストは削除しない（旧エンジンを参照するテストは無い。文言の照合をキーの照合へ直すのは T004 で行い、件数は保つ）
- API キーの実値をリポジトリ・テスト・ログに置かない（テストは `"test-key-123"` 等の偽値）
- 外部 API を呼ぶのは T020 の利用者の手動確認だけ
