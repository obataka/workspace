# spotify-playlist-automation

音楽雑誌の新譜レビューから「アーティスト名・アルバム名」の一覧（CSV）を作り、そのアルバムのトラック（Spotify は1アルバムにつき先頭50曲まで）を Spotify（または YouTube Music）のプレイリストへ追加するためのスクリプトと、Claude Code のスラッシュコマンド一式です。macOS での利用を前提にしています。

## 全体の流れ

1. **CSV を作る**（どちらか）
   - Kindle で開いた雑誌を撮影し、Claude Code が会話の中で画像を読む: `/magazine-to-csv`
   - `input/` に置いた画像を Claude API で読む: `/create-playlist-csv`（有料 API）
2. **`output/playlist.csv` を確認する**（`artist,album` の2列・ヘッダー付き）
3. **プレイリストへ追加する**: `/add-playlist-from-csv`

## スラッシュコマンド（`.claude/commands/`）

| コマンド | 引数 | 内容 |
|---|---|---|
| `/magazine-to-csv` | `<開始ページ> <終了ページ> [プレイリスト名]` | Kindle の見開きを `scripts/capture_kindle.sh` で撮影し、誌面のページ番号を読みながら終了ページまでめくる。レビュー作品を読み取って `output/playlist.csv` を書き、一覧を示して**登録してよいか確認してから** Spotify へ登録する。画像は会話の中で読むので Claude API は呼ばない |
| `/create-playlist-csv` | なし | `input/` の画像から `scripts/extract.py`（Claude API）で CSV を作る |
| `/add-playlist-from-csv` | `[プレイリスト名]` | `output/playlist.csv` のアルバムをプレイリストへ追加する |
| `/add-playlist-from-input` | `[プレイリスト名]` | 上の2つを続けて行う（画像 → CSV → プレイリスト） |

- プレイリスト名を省略したときの既定は `From Guitar Magazine` です（Spotify・YouTube Music 共通）。
- `/magazine-to-csv` は、誌面上端の雑誌名を `config/magazine_playlists.json` で引いてプレイリスト名を決めます（例: 「ギター・マガジン」→ `Guitar Magazine`）。対応表に無い雑誌は推測せず確認を求めます。

## スクリプト（`scripts/`）

| ファイル | 役割 |
|---|---|
| `run.py` | 入口。`extract.py` → プレイリスト追加の順に実行する。`--extract-only`（CSV まで）／`--playlist-only`（CSV から追加だけ）／`--youtube`（追加先を YouTube Music に）／最初の位置引数（`--` で始まらないもの）がプレイリスト名。終了時に `input/` の画像を削除する |
| `extract.py` | `input/` の画像（.jpg / .jpeg / .png / .gif / .webp）を Claude API（`claude-haiku-4-5`）で読み、`output/playlist.csv` を上書きする |
| `create_spotify_playlist.py` | CSV の各行を Spotify でアルバム検索し（先頭の1件を採用）、アルバムのトラック（`album_tracks` をページ送りしないため先頭50曲まで）をプレイリストへ追加する。同名のプレイリストが無ければ公開プレイリストとして新規作成する |
| `playlist_defaults.py` | 既定のプレイリスト名（`From Guitar Magazine`）。両方の追加スクリプトが import する |
| `create_playlist.py` | YouTube Music 版。**既存のプレイリストにだけ**追加する（新規作成はしない） |
| `auth.mjs` | Spotify の OAuth 認証。ブラウザでログインすると `~/.spotify-mcp/tokens.json` にトークンを保存する（`http://127.0.0.1:3000/callback` で待ち受け、5分でタイムアウト） |
| `capture_kindle.sh` | Kindle アプリの前面ウィンドウを `input/kindle_<連番>.png` に撮影する。`--next` で次の見開きへめくってから撮影する。終わると元の前面アプリに戻す |
| `with-secrets.sh` | 続けて書いたコマンドを、キーチェーンの Spotify 資格情報（`SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`）を環境変数に入れて実行する（`~/.claude/tools/secret-run.mjs` を使う） |
| `start-spotify-mcp.sh` | `with-secrets.sh` 経由で Spotify MCP サーバー（`npx @darrenjaws/spotify-mcp`）を起動する |

## セットアップ

### Python の依存

`requirements.txt` は無いので、使うものを入れてください。

```bash
pip install spotipy requests        # Spotify へ追加する
pip install anthropic               # extract.py（画像 → CSV を API で）を使う場合
pip install ytmusicapi              # YouTube Music へ追加する場合
```

### Spotify

Node.js 18 以上が要ります（`auth.mjs` が組み込みの `fetch` を使うため）。テスト（`.claude/verify.sh`）には Node 22 以上が要ります。認可 URL の `client_id` は secret-run により `***` と表示されますが、ブラウザは自動で開きます。

1. Spotify Developer Dashboard でアプリを作り、Redirect URI に `http://127.0.0.1:3000/callback` を登録します。
2. クライアント ID と Secret を Mac のキーチェーンに登録します。値が会話や履歴に残らないよう、**自分のターミナルで**1回ずつ実行してください（入力は表示されません）。
   ```bash
   node ~/.claude/tools/secret-run.mjs --store keychain --project spotify-playlist-automation --put SPOTIFY_CLIENT_ID
   node ~/.claude/tools/secret-run.mjs --store keychain --project spotify-playlist-automation --put SPOTIFY_CLIENT_SECRET
   ```
3. `scripts/with-secrets.sh node scripts/auth.mjs` で認証します。リダイレクト URI は既定で `http://127.0.0.1:3000/callback` です（環境変数 `SPOTIFY_REDIRECT_URI` で変えられます）。
4. Spotify へ追加するコマンドも `scripts/with-secrets.sh python3 scripts/run.py ...` の形で実行します。アクセストークンの期限が5分以内に切れる場合は、`create_spotify_playlist.py` が環境変数の資格情報で自動更新します。

秘密は `.env` に置きません。以前の `.env` が残っていても、どのスクリプトも読みません（`.gitignore` には残してあります）。

### Claude API（`extract.py` を使う場合だけ）

環境変数 `ANTHROPIC_API_KEY` が必要です。**画像1枚ごとに有料の API 呼び出しが発生します。** `/magazine-to-csv` は API を使いません。

### YouTube Music（`--youtube` を使う場合だけ）

このディレクトリに `browser.json`（ytmusicapi のブラウザ認証）を置きます。期限切れになったときの作り直し方は [docs/browser-json-update.md](docs/browser-json-update.md) にあります。

### Kindle の撮影（`/magazine-to-csv`）

Kindle アプリで雑誌を開き、開始ページを含む見開きを表示しておきます。スクリプトは `osascript` でキー操作・クリックを送り、`screencapture` で撮影するので、実行する端末アプリに macOS のアクセシビリティと画面収録の許可が要ります。

## ディレクトリ

| パス | 内容 | git |
|---|---|---|
| `input/` | 読み取る画像 | 無視 |
| `output/playlist.csv` | 抽出結果（`artist,album`） | 無視 |
| `config/magazine_playlists.json` | 雑誌名 → プレイリスト名の対応表 | 追跡 |
| `docs/` | 運用手順 | 追跡 |
| `plan/` `result/` | 過去の計画と結果の記録 | 追跡 |
| `.planning/` | Claude Code のセッション引き継ぎメモ | 無視（root の .gitignore） |
| `browser.json` `headers.txt` `.mcp.json` | 資格情報・端末固有の設定 | 無視 |
| `scripts/tests/` | テスト（`.claude/verify.sh` で pytest と node:test を両方流す） | 追跡 |
