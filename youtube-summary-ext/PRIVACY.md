# Privacy Policy — Right-Click Summary for YouTube

Last updated: 2026-12-07

[English](#english) | [日本語](#日本語)

## English

Right-Click Summary for YouTube ("the extension") shows a short AI summary of a YouTube video when you right-click it. This policy explains what data the extension handles and where it goes.

### Data the extension handles

| Data | Purpose | Where it is stored |
| :--- | :--- | :--- |
| The URL of the video you chose to summarize, and a fixed instruction text | Sent to the Gemini API to create the summary | Not stored by the extension (except as part of the cache key: the video ID) |
| Your Gemini API key | Used to call the Gemini API on your behalf | Only on your device (`chrome.storage.local`). Not synced between devices |
| Summaries and your summary language setting | Show a summary again without calling the API, and remember your preference | Only on your device (`chrome.storage.local`) |

### Where data is sent

- The extension sends data **only to Google's Gemini API** (`https://generativelanguage.googleapis.com`), using your own API key, and only when you ask for a summary or press the "Test" button.
- The extension **never sends any data to servers operated by the developer.** The developer has no server and cannot see your API key, the videos you summarize, or the summaries.
- The extension does not read your browsing history, YouTube account information, comments, or any page content. It uses only the URL of the video you choose to summarize (the link you right-clicked, or the page you are watching) and the click position used to place the popup. Nothing is stored or sent except the video URL.

### How Google handles the data

Requests to the Gemini API are governed by Google's terms, not by this extension. Under the [Gemini API Additional Terms of Service](https://ai.google.dev/gemini-api/terms), when you use the **free (unpaid) tier**, Google may use the content you submit and the generated responses to provide, improve, and develop Google products and machine learning technologies, and human reviewers may read and annotate API input and output. On the paid tier, Google states that it does not use prompts or responses to improve its products. The extension sends only the public video URL and a fixed instruction text, not your personal information.

### What the extension does not do

- No advertising, analytics, or tracking.
- No sale or transfer of data to third parties.
- No remote code: all code is included in the extension package.

### Removing your data

Delete your API key on the extension's options page, or remove the extension to delete everything it stored on your device.

### Contact

Please open an issue at <https://github.com/obataka/workspace/issues>.

## 日本語

YouTube 右クリック要約（以下「本拡張機能」）は、YouTube の動画を右クリックすると、AI による短い要約を表示します。本ポリシーは、本拡張機能が扱うデータと、その送信先を説明します。

### 扱うデータ

| データ | 用途 | 保存場所 |
| :--- | :--- | :--- |
| 要約を選んだ動画の URL と、固定の指示文 | 要約を作るために Gemini API へ送る | 本拡張機能は保存しない（キャッシュのキーとしての動画 ID を除く） |
| あなたの Gemini API キー | あなたの代わりに Gemini API を呼び出す | お使いの端末内だけ（`chrome.storage.local`）。端末間で同期しない |
| 要約結果と、要約の言語の設定 | 同じ動画を再度要約せずに表示する、設定を覚える | お使いの端末内だけ（`chrome.storage.local`） |

### 送信先

- 本拡張機能がデータを送るのは、**Google の Gemini API**（`https://generativelanguage.googleapis.com`）**だけ**です。あなたの API キーを使い、要約を選んだとき、または「テスト」ボタンを押したときにだけ送ります。
- **開発者が運営するサーバーへは、一切データを送りません。** 開発者はサーバーを持たず、あなたの API キー・要約した動画・要約結果を見ることはできません。
- 閲覧履歴、YouTube のアカウント情報、コメント、ページの内容は読みません。使うのは、要約を選んだ動画の URL（右クリックしたリンク、または見ているページ）と、小窓を出す位置に使うクリック位置だけです。動画の URL 以外は、保存も送信もしません。

### Google 側でのデータの扱い

Gemini API への送信内容は、本拡張機能ではなく Google の規約に従って扱われます。[Gemini API 追加利用規約](https://ai.google.dev/gemini-api/terms)によると、**無料枠（Unpaid Services）**では、送信した内容と生成された応答が、Google の製品・機械学習技術の提供・改善・開発に使われることがあり、人間のレビュアーが入力と出力を読んで注釈を付けることがあります。有料枠では、Google は入力と応答を製品の改善に使わないとしています。本拡張機能が送るのは公開動画の URL と固定の指示文だけで、あなたの個人情報は含めません。

### 行わないこと

- 広告・解析・追跡は行いません。
- データの販売や第三者への提供は行いません。
- 外部からコードを読み込みません（すべてのコードは拡張機能のパッケージに含まれます）。

### データの削除

オプションページで API キーを削除できます。本拡張機能を削除すると、端末内に保存したものはすべて削除されます。

### 問い合わせ

<https://github.com/obataka/workspace/issues> に Issue を作成してください。
