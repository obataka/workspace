# 決定記録（追記のみ）

## 索引
- 2026-11-25 Phase1 承認（介入ポイント1）
- 2026-11-25 grill-me の仕分け
- 2026-11-25 ST1 完了（Gemini エンジンの実機確認まで）
- 2026-11-25 ST2 完了（一覧から右クリックで要約 → 小窓。Windows・Mac で確認済み）
- 2026-11-25 ST3 完了（再生中の動画の右クリックから要約）
- 2026-11-25 ST4（予備エンジン）は保留（利用者の決定。日常使いで困ってから対応）
- 2026-11-27 日常使いの改善2件（小窓の見出し固定・Gemini タブの自動クローズ。FR-011 の逸脱）
- 2026-12-07 ストア公開版（specs/001-store-release-byok）Phase1 承認・US1/US2 着手
- 2026-12-07 ストア公開版 US1（掲載準備）完了
- 2026-12-07 ストア公開版 US2（BYOK 移行）完了・T020（利用者の手動確認）待ち
- 2026-12-16 公開版 1.0.0 の「接続できない」障害の修正（1.0.1。モデル差し替え・混雑の表示）

## 2026-11-25 Phase1 承認（介入ポイント1）

- spec.md・plan.md・tasks.md を一括レビューし、ユーザーが承認（SHA なし。git 管理しないため）
- 検収の方式: git の代わりにスナップショットの `diff -ru` を使う（Q24 承認）。`crit`（⑤）は使わない
- 決裁済みの★: 小窓の座標は `contextmenu` イベントで記録／毎回 `/app` へ遷移して新しいチャット／キューはメモリ保持／INV-ST2-11 は状態遷移で固定

## 2026-11-25 grill-me の仕分け

- 仕分け: constitution へ 0件（版 なし。`.specify/memory/constitution.md` は未作成）／spec.md へ 9件
- 承認された設計の SHA: なし（git 管理しない。ユーザー承認 2026-11-25）
- 逸脱: git 管理なし → `workflow.md` §3-3（専用ブランチ・起点コミット）と §2 のタスクごとのコミットは適用外。ユーザーの明示的な指示による
- 足場: `.specify/`（scripts・templates・constitution）が無いため、`/speckit-*` スキルは使えず、spec.md は手書きした。plan・tasks も同様になる
- 次の手順: ユーザーのレビュー → clarify の4点を決める → plan.md（言語別規約は JavaScript）→ tasks.md

## 2026-11-25 ST1 完了（Gemini エンジンの実機確認まで）

- 起点: `~/_snapshots/ST1-start/` ／ 完了: `~/_snapshots/ST1-done/`（レビュー修正前）。承認された設計の SHA: なし（git 管理しない）
- 逸脱（ユーザー承認済み）: FR-011 を「バックグラウンドのタブ」から「要約中だけ前面に出して戻す」へ（Q27 = A。非表示タブでは応答が描画されないため。実機で成功）。FR-015 の区切りを `---` から `【詳細】` へ（`---` は省かれ、`===詳細===` は `=詳細=` に崩れた）。spec.md・tasks.md に反映済み
- ★未指定の判断: ①ライブ配信は「要約不能」の断り文が要点3行に入り成功扱い。ST2 で失敗扱いにするか表示するかを決める ②タブ ID は `storage.local`＋ピン留め Gemini タブの流用（plan は session。再読み込みでの二重タブを避けるため。ブラウザ再起動時に利用者のタブを流用する恐れ。ST2 で見直し） ③120秒の上限は summarize 全体にかけた
- レビュー（①）の対応: 修正済み = 区切りの優先順位(I-7)・verify の0件(I-6)・非 EngineError の TAB_LOST 化(I-1)・全体の上限(I-2)・停止ボタン未検出の UI_CHANGED(I-3)・hidden の TAB_HIDDEN(I-4)・戻し処理(M-1/M-2)・下書き上書き(M-7)・文書の食い違い。ST2 へ回す = タブ ID の保存先(I-5)・ping の遷移前文書(M-3)・エンジン排他(M-4)・コード一覧(M-5)・DOM 複製の負荷(M-6)・manifest の参照確認(M-8)
- ③ simplify（4観点）: 挙動を変えない整理を適用。見送り = 完了検出の比較を innerHTML に変える案（挙動が変わりうる）、waitFor の共通化、summarize の分割（T207 で keepalive と一緒に見直す）
- ④ 再レビューの対応（ユーザー承認 = 方針A）: 修正済み = ドライバの上限を絶対時刻で外側より5秒短く渡し、hidden は一度でも見たら覚える（I-1。原因コードが利用者に届くように）／verify の件数の正規表現を要約行に固定（I-2）／区切りの行を要点に入れない（M-4）／INV-ST1-05・06 の整理（M-5）／改行を LF に統一（M-6。原因: Windows の Python の open() が CRLF で書き出していた）。ST2 へ回す = 上限超過後も run() が裏で続く（M-1。中止の仕組み）・TAB_LOST の包み直しが広い（M-2）・回答が極端に短いと「回答を停止」を見逃す可能性（M-3）
- 未確認: UI_CHANGED と TAB_HIDDEN の出し分けは、実機で再現していない（画面の構造変更・タブが裏に回る状態を意図的に作っていない）。成功の経路は修正後に実機で確認する
- 結果: 最終スナップショット `~/_snapshots/ST1-final/`。再開は ST2（T201〜）。T207 で、dev-bridge.js・debug-log.js・dlog・devSummarize 系・dev-* 処理・lastDev を削除する

## 2026-11-25 ST2 完了（一覧から右クリックで要約 → 小窓。Windows・Mac で確認済み）

- 起点: `~/_snapshots/ST2-start/`（= ST1-final）／ 最終: `~/_snapshots/ST2-final/`。承認された設計の SHA: なし（git 管理しない）。仕分け: tasks.md の ST2 のとおり（初物なし）
- ★未指定の判断: ①キャッシュに期限・無効化の手段が無く、断り文（ライブ配信の「要約不能」など）も保存される（再要約できない。ST3 以降で「再要約」を検討）②キューの上限（130秒）はエンジンの上限（120秒）より10秒長い。エンジンが先に終わる前提で、上限超過後に run() の実体を止める仕組みは無い（AbortSignal は ST4 か次の整理で）③小窓は service worker が応答を返さない場合の備えが無い（「生成中…」のまま残りうる。小窓側の時間切れは未実装）
- 設計の決定: コンテンツスクリプトは youtube.js（クラシック）が、ES モジュールの overlay.js を動的 import（web_accessible_resources）／右クリック座標は content 側で記録し、対象 URL は contextMenus の linkUrl から取る（plan §3-1 の共通メッセージ `{type:"summarize"}` は ST3 の player-menu で必要になるので、そこで作る）／keepalive は残す（軽い呼び出し・停止は実測で起きなかったが念のため）
- 開発用コード（dev-bridge・debug-log・診断ログ・devSummarize）は T207 で削除済み
- レビュー（①）: Important 5件・Minor 9件。修正済み = 配線・保存の失敗で小窓を「生成中…」のまま残さない／小窓を開けない場合は要約を始めない（小窓の側が `{ok}` を返し、service worker はその応答で判定する）／通知先の例外でキューが止まらない／「詳細を見る」・画面サイズ変更で位置を収め直す（ResizeObserver＋window の resize。閉じるときに解除）／Shadow DOM を closed に／モジュール読み込み失敗のログ分離／静的テスト（リスナーは click と resize だけ）／テストの時間待ち依存を解消。持ち越し = 上述の★②・キャッシュの無効化・全画面時の表示（ST3）・通知先の失敗の `console.warn`・タブ ID の保存先ほか（ST1 の持ち越し）
- ③ simplify（4観点）: コメントの断定・比喩の修正、不要な既定値の削除、ResizeObserver の解除（私が②で入れた不具合を効率観点が検出）。④再レビュー: Important 1件（I-1）→ 修正（承認済み・方針A）
- 実機確認: 修正後も Windows で動作確認 OK（利用者）。途中で「Unsafe attempt to load URL … overlay.js」のエラーが出たが、YouTube のタブの再読み込みで解消した（拡張機能の再読み込み後は、開いている YouTube のタブも再読み込みが要る。原因はタブの状態と推定。コードは変えていない）
- Mac: 利用者が同じフォルダを読み込んで動作確認 OK（T208 後半）
- 次: ST3（再生中の動画の右クリックメニュー。T301〜）。再開時は plan.md の ST3 と、本ファイルの末尾を読む

## 2026-11-25 ST3 完了（再生中の動画の右クリックから要約）

- 起点: `~/_snapshots/ST3-start/`（= ST2-final）／ 最終: `~/_snapshots/ST3-final/`。承認された設計の SHA: なし（git 管理しない）。初物: 1つ（YouTube 独自メニューの画面構造への依存。観測は plan/U-notes.md T301・T303）
- ★決定（承認済み）: ①入口は、独自メニューへの差し込み（T301）と、Shift＋右クリックの標準メニュー（T302）の両方 ②独自メニューからは `{type:"summarize", url}` を service worker へ送り、`startSummary` を一覧・標準メニューと共通にした（plan §3-1 の `videoId` から url へ変更。検証を `videoIdFromUrl` の1か所に集めるため。plan.md に反映済み）③全画面中は、小窓を `fullscreenElement` の配下へ付け替える（video / iframe のときは documentElement）
- ★未指定の判断: ①独自メニューは再生ページ（`/watch`・`/shorts/`）でだけ差し込み、ミニプレーヤー・ホームのホバー再生には出さない（URL から動画を決められないため。保険のメニューも再生ページだけ） ②選択後のメニューの閉じ方は、body への合成クリック（実機で閉じることを確認したが、他のページ要素のクリック処理にも届く恐れがある。Escape の keydown に替えられるかは未確認） ③service worker の入口は、送り手を YouTube のトップフレームに限った
- レビュー（①）: Important 3件・Minor 8件。修正済み = 再生ページ以外に差し込まない(I-1)／`fullscreenchange` で小窓を付け替え(I-2)／握りつぶしをやめ警告を残す・拡張機能の再読み込み後の同期例外でもメニューを閉じる(I-3)／キーボードの既定動作・repeat(M1)／送り手の検証(M3)／video・iframe の全画面(M5)／テストを強化（二重注入・リトライ・送信内容・警告）(M6)。持ち越し = `/live/` URL（M4）・初回のメニュー生成が遅い環境でのリトライ(M7)・合成クリックの代替(M2)
- ③ simplify（4観点）: URL パターンの重複を集約、`attachToTop` → `attachToFullscreenRoot`、`startSummaryLogged`、コメントの強さを実際の確認に合わせた。④再レビュー: Important 1件（再生ページ以外で、差し込み済みの項目から依頼が飛ぶ）→ 修正（承認済み・方針A）= 選択時にも再生ページを確かめる／判定を `/watch` 完全一致に／呼び出し順・reject・URL 変化のテストを追加／`overlay-state` の静的テストを、`document` へのリスナーを `fullscreenchange` の1つに限る形へ
- 実機: レビュー前に5項目（独自メニュー・Shift＋右クリック・動画移動後・全画面・ホーム往復）OK
- 未確認（実機）: Shorts・ミニプレーヤー（上の3点は、利用者が OK と確認済み）
- ST3 完了後の変更（利用者の指摘: 動くたびに拡張機能のエラー欄へエラーが出る）: エラーは `Unsafe attempt to load URL …/overlay.js from frame …（youtube.js:22）`。動作はしていたが、`youtube.js` が `overlay.js` を動的 `import` する経路が、Chrome にエラーとして記録され続けた（YouTube のタブの再読み込みでも消えなかった。原因の機構は確かめていない）。対応: 動的 import をやめ、`position.js`・`overlay-state.js`・`overlay.js` をクラシックスクリプトにして、`manifest.json` の `content_scripts` に依存順で直接並べた（`web_accessible_resources` は削除）。関数は `globalThis.__ytSummary` に公開。テストは `node:vm` で読み込む（`test-support/load-classic.js`）。読み込み順と import 不使用は `test/content-scripts-load.test.js` で固定。plan.md §2 の「`overlay.js` は ES モジュール」前提は、この変更で不要になった。実機で、エラー欄に新しいエラーが出なくなったことと、ST3 の実機確認3点（独自メニューから要約が始まる／全画面に入る前から出していた小窓が全画面でも見える／全画面で小窓の×・「詳細を見る」を操作しても動画が止まらない）を、利用者が OK と確認した（「OK」の一言での確認。個別の文面は残っていない）
- 次: ST4（予備エンジン。優先度 P3。着手するかは利用者が判断）。再開時は plan.md の ST4 と、本ファイルの末尾を読む

## 2026-11-25 ST4 は保留（利用者の決定）

- ST1〜ST3 で、Gemini のタブを使う主軸エンジンによる要約が、一覧・再生中の動画の両方から動く（Windows・Mac で確認済み）。ST4（`agy` → `claude -p`、Native Messaging）は、優先度 P3 のまま着手しない。
- 再開の目安（日常使いで次のいずれかに困ったとき）: Gemini が使えない・遅い／Gemini のタブが前面に出る挙動が邪魔／ログインが切れやすい。
- 先に直す候補（ST4 より小さい）: 再要約の手段（キャッシュの無効化。断り文も保存される）／小窓側の時間切れ（service worker が応答しない場合）／上限超過後に Gemini 側の実行を止める仕組み／タブ ID の保存先（`storage.local` とピン留めタブの流用の見直し）／エラーコードの一覧化／Shorts・ミニプレーヤーの確認。
- 再開時は、plan.md の ST4 と、本ファイルの末尾を読む。

## 2026-11-27 日常使いの改善2件（小窓の見出し固定・Gemini タブの自動クローズ）

- ストーリー名: ST4 保留中の個別改善（plan.md に無い飛び込み）／ 起点コミット: なし（git 管理外）／ 承認された設計の SHA: なし（git 管理外。承認はチャットで取得）
- 不変条件: ①小窓の本文をスクロールしても、見出し（タイトルと×）は小窓の上部に残る ②拡張機能が作った Gemini タブだけを、要約の終了後に閉じる（利用者の既存タブは閉じない）
- 変更: ①`overlay.js` の `.box` を縦 flex・`overflow: hidden` にし、`.body` だけ `overflow: auto` ②`gemini-tab.js` の `prepareTab` が新規作成を通知し、`summarize` の `finally` で元のタブへ戻した後に `closeCreatedTab` で閉じる（保存済みタブ ID も削除）。`README.md`・`spec.md` FR-011 を更新
- 逸脱（ユーザー承認済み）: FR-011 は「ピン留めタブを再利用する」だった。「要約のたびに作って閉じる」へ変更（利用者の決定: 開きっぱなしが邪魔）。毎回の読み込み分だけ遅くなる可能性があるが、未計測
- ★未指定の判断: ①見出しの固定は sticky ではなく flex で分離（sticky は上余白の分だけ本文が見切れる） ②閉じる対象は拡張機能が作ったタブのみ（常に閉じる案は、普段使いのタブを巻き込むため却下） ③閉じる失敗は `console.warn` のみで要約結果は返す
- 結果: 既存テスト52件 pass。スタイルとタブ操作を検査するテストは無く、2件とも実機で確認済み（利用者）。移行時の注意: 既存の開きっぱなしのタブは自動では閉じない（手動で1回閉じる）
- 次: 先に直す候補（上の ST4 保留の節）は変わらず。再開時は本ファイルの末尾を読む

## 2026-12-07 ストア公開版（specs/001-store-release-byok）Phase1 承認・着手

- 設計: `specs/001-store-release-byok/`（spec・plan・research・data-model・contracts・quickstart・tasks）。承認された設計の SHA: `c35b3d7`（main）
- 起点: ブランチ `001-store-release-byok`、起点コミット `c35b3d7`。これ以降は git 管理（個人版の「git 管理しない」方針は、公開版では適用しない）
- 仕分け: constitution へ 0件（版 なし。`.specify/memory/constitution.md` は未作成）／spec.md へ 6件（Clarifications Session 2026-12-07）
- 決裁済みの★: 旧エンジン（gemini-tab.js・gemini-driver.js）は削除／要約の出力言語は設定ページで選ぶ（既定は UI 言語）／入力は動画 URL のみ（字幕の代替なし）／設定は独立したオプションページ／問い合わせは workspace リポジトリの Issues のみ／モデルは gemini-4-hydrogen（無料枠で使えなければ gemini-3.5-flash-lite。T020 で確認）
- 再開時: `specs/001-store-release-byok/tasks.md` のチェック状況と、本ファイルの末尾を読む

## 2026-12-07 ストア公開版 US1（掲載準備）完了

- ストーリー: specs/001-store-release-byok の User Story 1 ／ 起点 `890c56d` ／ 承認された設計 `c35b3d7` ／ 仕分け: 上の Phase1 承認の節のとおり
- ★未指定の判断: ①`t()` は訳の無いキーでキー名を返す ②アイコンは `tools/make-icons.mjs` の生成物（藍色の角丸に横線3本） ③画面に出る文言はすべて辞書化。console の文・`prompt.js`・旧エンジン2ファイルは検査の対象外（除外は `test/no-hardcoded-text.test.js` の1か所）
- レビュー（story-review・Solo）: 修正済み = 起動時のメニュー再作成の文言・アイコン寸法の照合・文言検査の精度・PRIVACY.md と撮影手順の記述（`b72029a`）、simplify（`9fad292`）。Critical・Important の残りなし
- 持ち越し（Minor）: ①時間切れ以外のエンジンのエラー文は日本語のまま（旧エンジンの文。US2 でエンジンごと置き換える）②掲載文の「Collected: none」が、ストアの「収集」の定義と合うか未確認（提出前に利用者が確認）③失敗コード→文言の対応が分散（US2 の error-display.js で1か所にする）
- 結果: テスト 66 件 pass（52 → 66）。手動確認（quickstart S1-1〜S1-3）は未実施。次は US2（T009〜）

## 2026-12-07 ストア公開版 US2（BYOK 移行）完了・T020 待ち

- ストーリー: specs/001-store-release-byok の User Story 2 ／ 起点 `f8693e1` ／ 承認された設計 `c35b3d7`
- ★未指定の判断: ①要約の流れを `summary-flow.js` に切り出し、依存を引数で受ける ②設定ページの「テスト」は入力中のキーを先に保存してから試す（レビュー R で変更。要約が使うキーと同じものを試すため）③`storage.local` をコンテンツスクリプトから読めないよう `setAccessLevel` を呼ぶ（レビューで追加。効くかは実機で未確認。失敗しても起動は止めない `67b2238`）
- 逸脱: `options_page` の追加を T017 から T018 へ移した（設定ページのファイルができる前に manifest が存在しないファイルを指さないように）。plan 構成の `summary-flow.js`・`error-display.js` は tasks 作成時に追加済み
- レビュー（story-review・Solo）: ①の指摘 R1〜R9 を修正（`bcd5853`）。③simplify は④で Important（設定の戻り値を固定するテストが無い）が出たため規則どおり破棄。Critical・Important の残りなし
- 結果: テスト 114 件 pass（66 → 114）。実 API への通信は未実施
- 次: T020 ─ 利用者が quickstart の手動確認（Q0〜Q6）を行い、R1（Hydrogen の無料枠）・R3（無効キーのステータス）・R7（英語の区切り）・Q2c（AI Studio のリンク）・Q1（setAccessLevel）の結果を research.md に追記する

## 2026-12-16 公開版 1.0.0 の「接続できない」障害の修正（1.0.1）

- 飛び込み（Orca 経由の調査依頼）／ブランチ `fix/gemini-503` ／起点 `bcd3a39` ／設計はチャットで承認（2026-12-16）
- 原因: `gemini-4-hydrogen` が混雑で 503 `UNAVAILABLE` を返し、`api-error.js` が 5xx を `NETWORK` に分類していたため「接続できません」と表示された。同じキーで `gemini-3.5-flash-lite` は 200（設定ページの Console で実測）
- ★未指定の判断: ①モデルは flash-lite に固定（503 時だけ切り替える案は不採用）②500・502・503・504 を新コード `UNAVAILABLE`（501・505 等は `NETWORK` のまま）③自動の再試行はしない（R3 を維持）
- 不変条件: `INV-US2-03`（5xx の分類）・`INV-US2-04`（モデル＝flash-lite）・`INV-US2-11`（9種のコード）・`INV-US2-16`（テストの5種の表示）。tasks.md・contracts C2/C4/C6/C7・research R1/R3・spec FR-009 を更新
- レビュー: code-reviewer で Critical 0・Important 4（設計文書の未更新・ID と定義の不一致・5xx の範囲・en 文言の断定）→ すべて修正。Minor の「testResultKey の全戻り値の辞書照合」は持ち越し
- 結果: テスト 117 件 pass。`youtube-summary-ext-v1.0.1.zip` を作成（ファイル構成は 1.0.0 と同じ）
- 次: 利用者が 1.0.1 の zip をストアへ再提出する。T020 の残り（R3 の無効キーのステータス・R7・Q2c・Q1）は未確認のまま
