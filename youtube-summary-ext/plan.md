# 実装計画: YouTube 動画要約の右クリック拡張機能

- 対象仕様: `spec.md`（2026-11-25 レビュー済み・clarify 済み）
- 状態: ドラフト（ユーザーのレビュー待ち）

## 1. Technical Context

| 項目 | 内容 |
| :--- | :--- |
| 言語・実行環境 | JavaScript（ES2022）。Chrome Manifest V3。ビルド工程なし |
| 依存パッケージ | なし（外部パッケージを使わない。テストは Node.js 標準の `node:test`） |
| 保存先 | `chrome.storage.local`（要約のキャッシュ）、`chrome.storage.session`（実行中の状態） |
| テスト | 純粋なロジックは `node --test`。画面に依存する部分は、`claude-in-chrome` での手動の疎通確認 |
| 対象環境 | Chrome。Windows と Mac。個人利用。「パッケージ化されていない拡張機能」として読み込む |
| 制約 | サーバー常駐なし。有料 API なし。git 管理なし |
| 言語別規約 | `~/.claude/languages/` に JavaScript 用のファイルは無い。近い `typescript.md` を読み、設計に効く条文を確認した。**該当は §2 のみ**: 応答完了の監視（ポーリング）は、ユーザー操作の「要約」と区別し、監視のたびに小窓を更新しない。§1（Python 境界）と §3（自動スクロール）は該当しない |

### Constitution チェック

`.specify/memory/constitution.md` は存在しない（`DECISIONS.md` に記録済み）。評価の対象は無い。`~/.claude/rules/` に対しては、次のとおり評価した。

- `coding.md` §4（有料 API）: Gemini API を使わないので該当なし。
- `coding.md` §6（機密情報）: 秘密情報を扱わない。
- `coding.md` §8（docstring）: 全関数に JSDoc を付ける。
- `coding.md` §1（再利用）: 新規のリポジトリで、再利用する既存実装は無い。

## 2. 全体構成

```
youtube-summary-ext/
  manifest.json
  src/
    background/
      service-worker.js     メニュー登録・要求の受付・キュー・エンジン呼び出し
      queue.js              直列キュー（純粋ロジック）
      cache.js              動画IDごとのキャッシュ（chrome.storage.local）
      engines/
        engine.js           エンジンの共通の形（summarize の契約）
        gemini-tab.js       Gemini タブの操作（タブ作成・遷移・メッセージ送受信）
    content/
      youtube.js            右クリック座標の記録・小窓の表示依頼の受信
      overlay.js            小窓（Shadow DOM）。×ボタンのみで閉じる
      player-menu.js        YouTube 独自メニューへの差し込み（壊れやすいので分離）
      gemini-driver.js      gemini.google.com 上で入力・送信・応答取得
    shared/
      video-id.js           URL・要素から動画IDを取り出す（純粋ロジック）
      parse-summary.js      `---` で3行要約と詳細に分ける（純粋ロジック）
      position.js           小窓の位置を画面内へ補正する（純粋ロジック）
      prompt.js             Gemini への指示文の組み立て
  test/                     node:test。純粋ロジックのみ
  spec.md  plan.md  tasks.md  plan/DECISIONS.md
```

**分け方の理由**: 画面（DOM）に触れる部分と、触れない純粋ロジックを分けて、後者を `node --test` で固定できるようにする。YouTube と Gemini の画面変更で壊れるのは `player-menu.js` と `gemini-driver.js` に限定し、他へ波及させない。

## 3. 主な処理の流れ

### 3-1. 要約の依頼（一覧・再生中の共通）
1. `content/youtube.js` が `contextmenu` イベントの座標を記録する（FR-004）。対象の URL は、一覧では `contextMenus` の `linkUrl`、独自メニューでは `player-menu.js` が `location.href` から渡す（ST3 の決定）。
2. 利用者が「要約」を選ぶ。メニューは `contextMenus`（一覧のリンク上と Shift＋右クリック。FR-001・003）か、`player-menu.js` が差し込んだ項目（FR-002）。
3. 一覧・標準メニューは `contextMenus` のクリックで、独自メニューは `{type: "summarize", url}` のメッセージで、バックグラウンドの同じ入口（`startSummary`）へ入る。動画ID は URL から `videoIdFromUrl` で取り出す（検証を1か所に集めるため、ID ではなく URL を送る。ST3 の決定）。
4. バックグラウンドはまずキャッシュを引く（FR-009）。あれば即返す。
5. 無ければ直列キューへ積み（FR-016）、小窓へ「生成中…」か「順番待ち」を送る。
6. 自分の番になったら、エンジンの `summarize` を呼ぶ。120秒で打ち切る（FR-017）。
7. 結果を `parse-summary.js` で分け、キャッシュへ保存して、小窓へ送る。

### 3-2. Gemini エンジン（FR-011・015）
1. ピン留めのバックグラウンドタブを探す。無ければ作る。
2. 毎回 `https://gemini.google.com/app` へ遷移し直して、新しいチャットにする。
3. `gemini-driver.js` が `div.ql-editor` に指示文（動画 URL 入り）を入れて送信する。
4. 応答の完了を検出し、最後の `model-response` の `.markdown` のテキストを返す。
5. 完了検出は、生成中の画面を**まだ観測していない**（U2）。実装の最初に観測して決める。暫定案は「応答が出てから、本文が一定時間変化しない」。

### 3-3. 小窓（FR-005〜007）
- ページ側の Shadow DOM に作り、YouTube の CSS と干渉しない。
- 位置は記録した座標の付近。`position.js` で画面内へ補正する。
- 閉じるのは×ボタンのみ。外側クリックと Esc のハンドラは**付けない**。

## 4. エラーの区分（`review.md` §1）

| 区分 | 例 | 扱い |
| :--- | :--- | :--- |
| 致命的（再試行しても直らない） | Gemini 未ログイン、画面構造が変わって入力欄が無い | 原因の分かる文を小窓に出して終了 |
| 一時的 | 応答の待ち時間切れ、タブの読み込み失敗 | 「時間切れ」等を出して終了。自動再試行はしない（利用者が右クリックし直す） |
| 冪等性 | 同じ動画の連続要求 | 実行中・待ち行列にある動画 ID と同じ要求は、新しい処理を作らず同じ結果を待つ |

## 5. 未検証の確認計画（確認順）

| 順 | 項目 | 確認方法 | 結果で変わること |
| :--- | :--- | :--- | :--- |
| 1 | U6 バックグラウンドのピン留めタブで応答が返るか | 拡張機能で実際にタブを作って要約を1回走らせる | 返らない場合は、タブをアクティブにする、専用ウィンドウにする（Q21 の B）へ変更 |
| 2 | U2 応答完了の検出 | 生成中の画面を観測し、停止ボタンなどの目印を探す | 目印があれば暫定案より優先する |
| 3 | U1 字幕なし・長時間・ライブ | 該当する動画を各1本で試す | 要約できない場合は FR-010 の文言を決める |
| 4 | U4 YouTube 独自メニューへの差し込み | 実際のプレーヤーで確認する | 不安定なら保険（FR-003）を主にする |
| 5 | U3 Native Messaging・Mac・課金 | 予備エンジンの段階で確認する | `agy` が使えなければ `claude -p` のみにする |
| 6 | U5 規約 | 個人利用として許容する（利用者の判断。コードでは検証できない） | — |

## 6. 段階分け（`tasks.md` の下書き。確定は tasks.md）

初物の数え上げ（`workflow.md` §2-7）を、段階ごとに仮置きする。

| 段階 | 届ける能力（1文） | 初物 |
| :--- | :--- | :--- |
| ST1 | 拡張機能が Gemini に動画の要約を依頼し、結果の文字列を得る（U6・U2・U1 を確認） | 1つ: 拡張機能の初めての読み込みと疎通（Gemini の画面の自動操作を含む） |
| ST2 | 一覧のリンクを右クリックして「要約」を選ぶと、位置付近の小窓に結果が出る（キャッシュ・キュー・時間切れを含む） | なし |
| ST3 | 再生中の動画の右クリックメニューから要約できる（U4。保険の標準メニューを含む） | 1つ: YouTube 独自メニューの画面構造への依存 |
| ST4 | Gemini が使えないときに、端末側（`agy`、次に `claude -p`）で要約できる | 1つ: Native Messaging ホストの設置（Windows と Mac） |

ST4 は優先度 P3。ST1〜ST3 の後で、必要になった時点で着手する。

## 7. リスク

- Gemini の画面変更で `gemini-driver.js` が壊れる。保険は ST4 と、原因の分かるエラー文。
- YouTube の画面変更で `player-menu.js` が壊れる。保険は Shift＋右クリックの標準メニュー。
- 規約上の扱い（U5）は、コードでは解消できない。個人利用として許容する前提。
- git を使わないので、壊れたときの戻しは手動のコピーだけ。ST ごとの完了時にフォルダの複製を取ることを推奨する。
