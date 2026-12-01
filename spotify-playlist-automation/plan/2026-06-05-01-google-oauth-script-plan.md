# Plan: Google OAuth 認証スクリプト作成

## Context

YouTube Music の ytmusicapi が使用している `browser.json`（ブラウザ Cookie 認証）が期限切れになり、
プレイリストへのアクセスが不可になった。ytmusicapi 組み込みの OAuth デバイスフロー（`ytmusicapi oauth` コマンド）も
Google 側の制約で正常に動作しない。

Spotify 認証（`scripts/auth.mjs`）と同じローカルサーバーコールバック方式で
Google OAuth 認証スクリプトを作成し、ytmusicapi が求める `oauth.json` を生成することで
安定した認証を実現する。

## 変更ファイル

| ファイル | 変更種別 | 内容 |
|----------|----------|------|
| `scripts/google_auth.py` | 新規作成 | Google OAuth ローカルサーバー認証スクリプト |
| `scripts/create_playlist.py` | 修正 | browser.json → oauth.json + OAuthCredentials に変更 |
| `.env` | 修正 | GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET を追記 |

## 実装方針

### scripts/google_auth.py（新規）

Spotify の `auth.mjs` と同じパターンで実装。

1. `.env` から `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` を読み込む
2. Google OAuth 認可 URL を生成し、ブラウザで開く（`open` コマンド）
3. `http.server.HTTPServer` でポート 3001 にローカルサーバーを起動
4. `/callback?code=...` を受信したら認可コードをトークンに交換
5. `oauth.json` を ytmusicapi の形式で保存

**保存する oauth.json の形式（ytmusicapi が要求するキー）:**
```json
{
    "scope": "https://www.googleapis.com/auth/youtube",
    "token_type": "Bearer",
    "access_token": "...",
    "refresh_token": "...",
    "expires_at": 1234567890,
    "expires_in": 3600
}
```

**Google OAuth エンドポイント:**
- 認可 URL: `https://accounts.google.com/o/oauth2/v2/auth`
- トークン交換: `https://oauth2.googleapis.com/token`
- スコープ: `https://www.googleapis.com/auth/youtube`
- リダイレクト URI: `http://127.0.0.1:3001/callback`（`.env` に追記）

### scripts/create_playlist.py（修正）

`YTMusic(str(BROWSER_JSON))` を以下に変更:

```python
from ytmusicapi.auth.oauth import OAuthCredentials

CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
OAUTH_JSON = PROJECT_DIR / "oauth.json"

credentials = OAuthCredentials(client_id=CLIENT_ID, client_secret=CLIENT_SECRET)
yt = YTMusic(str(OAUTH_JSON), oauth_credentials=credentials)
```

`.env` から環境変数を読み込む処理を追加（`python-dotenv` を使用 or 手動パース）。

### .env（修正）

```
GOOGLE_CLIENT_ID=<ユーザーが取得したクライアントID>
GOOGLE_CLIENT_SECRET=<ユーザーが取得したシークレット>
GOOGLE_REDIRECT_URI=http://127.0.0.1:3001/callback
```

## 前提条件

- Google Cloud Console で作成した OAuth クライアントの「承認済みリダイレクト URI」に
  `http://127.0.0.1:3001/callback` を追加する必要がある（ユーザー作業）

## 検証手順

1. ユーザーが `.env` に `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` を追記
2. Google Cloud Console でリダイレクト URI `http://127.0.0.1:3001/callback` を追加
3. `python3 scripts/google_auth.py` を実行 → ブラウザで認証 → `oauth.json` 生成を確認
4. `python3 scripts/run.py --playlist-only "From Acoustic Guitar Magazine"` でプレイリスト追加を確認
