# Plan: Spotify プレイリスト作成対応（Spotify デフォルト化）

## Context

YouTube Music のみ対応していたプレイリスト自動化ツールを Spotify 専用に切り替える。
YouTube Music のコードは将来的な切り戻し用に残すが、通常フローでは呼ばれない。
既存の Claude コマンド（`/add-playlist-from-csv`, `/add-playlist-from-input`）は変更なしで動作し、
Spotify にプレイリストが作成される。YouTube に戻したい場合は `--youtube` フラグで対応。

## 変更ファイル一覧

| ファイル | 変更種別 | 概要 |
|---|---|---|
| `scripts/create_spotify_playlist.py` | 新規作成 | CSV → Spotify プレイリスト作成 |
| `scripts/run.py` | 修正 | デフォルトを Spotify 化。`--youtube` フラグで旧動作 |
| `.claude/commands/add-playlist-from-csv.md` | 修正 | Spotify デフォルト、説明文更新 |
| `.claude/commands/add-playlist-from-input.md` | 修正 | Spotify デフォルト、説明文更新 |

## 実装詳細

### 1. `scripts/create_spotify_playlist.py`（新規）

`create_playlist.py`（YouTube Music版）と対称な構造で実装。

**トークン管理:**
- `~/.spotify-mcp/tokens.json` から `accessToken` / `refreshToken` / `expiresAt` を読み込む
- `expiresAt < now + 5min` なら `.env` の `CLIENT_ID`/`CLIENT_SECRET` で refresh
- 更新後は `tokens.json` に書き戻す（MCP サーバーと共有）

**プレイリスト作成の注意点:**
- `sp._post("me/playlists", ...)` を使う（`user_playlist_create()` は403になるため）
- トラックは100件ずつに分割して追加（Spotify API 上限対応）

### 2. `scripts/run.py`（修正）

デフォルトを Spotify に変更。`--youtube` フラグで旧動作（YouTube Music）に切り替え可能。

### 3/4. Claude コマンド（修正）

description を「Spotify」に更新。`--youtube` フラグの注記を追加。

## 検証手順

```bash
python3 scripts/run.py --playlist-only "Test From Guitar Magazine"
```
