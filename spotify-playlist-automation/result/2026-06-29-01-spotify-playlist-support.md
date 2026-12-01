# Spotify プレイリスト作成対応

## A. System Interaction Flow

```
/add-playlist-from-csv "プレイリスト名"
  └→ python3 scripts/run.py --playlist-only "プレイリスト名"
        └→ scripts/create_spotify_playlist.py "プレイリスト名"
              ├→ ~/.spotify-mcp/tokens.json（トークン読み込み）
              ├→ .env（期限切れ時のリフレッシュ用 CLIENT_ID/SECRET）
              ├→ output/playlist.csv（アーティスト・アルバム一覧）
              ├→ Spotify API: sp.search() → sp.album_tracks()
              ├→ Spotify API: sp._post("me/playlists") → プレイリスト作成
              └→ Spotify API: sp.playlist_add_items() → トラック追加

YouTube Music に戻す場合:
  └→ python3 scripts/run.py --playlist-only --youtube "名前"
        └→ scripts/create_playlist.py（既存・変更なし）
```

## B. Responsibility Matrix

| ファイルパス | クラス/メソッド名 | 処理の目的・役割 | 相互作用する相手 |
|:---|:---|:---|:---|
| `scripts/create_spotify_playlist.py` | `main()` | CSVを読み込みSpotifyにプレイリスト作成 | Spotify API |
| `scripts/create_spotify_playlist.py` | `get_spotify_client()` | トークン管理・spotipy初期化 | `~/.spotify-mcp/tokens.json`, `.env` |
| `scripts/create_spotify_playlist.py` | `search_album_tracks()` | アルバム検索→トラックURI取得 | Spotify API |
| `scripts/create_spotify_playlist.py` | `add_tracks_in_chunks()` | 100件ずつ分割してトラック追加 | Spotify API |
| `scripts/create_spotify_playlist.py` | `refresh_token()` | アクセストークン更新 | Spotify Token API |
| `scripts/run.py` | `main()` | `--youtube` フラグで振り分け | `create_spotify_playlist.py` or `create_playlist.py` |
| `.claude/commands/add-playlist-from-csv.md` | - | スキル定義（Spotifyデフォルト化） | `run.py` |
| `.claude/commands/add-playlist-from-input.md` | - | スキル定義（Spotifyデフォルト化） | `run.py` |

## C. 設計の意図・クリティカルポイント

### 1. `sp._post("me/playlists")` を使う理由
spotipy の `user_playlist_create()` は `/v1/users/{user_id}/playlists` を呼ぶが、
このエンドポイントは 403 Forbidden になる（`user-read-private` スコープ不足によるアクセス制限）。
`/v1/me/playlists` を直接叩く `sp._post()` を使うことで回避している。

### 2. トークン管理は `~/.spotify-mcp/tokens.json` を共有
MCP サーバー（Node.js）と Python スクリプトが同一トークンファイルを読み書きする。
スクリプトがリフレッシュした場合、MCP サーバーも次回呼び出し時に新トークンを読み込む。

### 3. YouTube Music コードは保持
`--youtube` フラグで従来通り YouTube Music へも追加可能。
`scripts/create_playlist.py` は一切変更していない。

## 検証結果

- `python3 scripts/run.py --playlist-only "Test From Guitar Magazine"` 実行
- 4アルバム / 38トラックが Spotify プレイリストに追加されることを確認
- URL: `https://open.spotify.com/playlist/57hErxISIqJrtunEeJsBTs`（テスト後削除）
