# Spotify 既存プレイリストへの追加対応

## A. System Interaction Flow

```
python3 scripts/run.py --playlist-only "プレイリスト名"
  └→ scripts/create_spotify_playlist.py
        ├→ find_playlist() でユーザーのプレイリスト一覧を検索（50件ずつページング）
        │    ├→ 同名あり → 既存プレイリストにトラックを追加
        │    └→ 同名なし → 新規プレイリストを作成してトラックを追加
        └→ add_tracks_in_chunks() でトラックを追加
```

## B. Responsibility Matrix

| ファイルパス | クラス/メソッド名 | 処理の目的・役割 | 相互作用する相手 |
|:---|:---|:---|:---|
| `scripts/create_spotify_playlist.py` | `find_playlist()` | 同名プレイリストを50件ずつ検索 | Spotify API (`current_user_playlists`) |
| `scripts/create_spotify_playlist.py` | `main()` | 既存検索→追加 or 新規作成→追加の振り分け | `find_playlist()`, `add_tracks_in_chunks()` |

## C. 設計の意図・クリティカルポイント

- YouTube Music版と同じ「同名あり→追加、なし→新規作成」の動作に統一
- `find_playlist()` はページング対応（50件以上プレイリストを持つユーザーにも対応）
- 既存プレイリストの場合、現在のトラック数をコンソールに表示して状況を確認できる

## 検証結果

1. 1回目: 「Guitar Magazine Test」が存在しない → 新規作成 → 38トラック追加
2. 2回目: 「Guitar Magazine Test」が存在する → 既存に追加 → 38トラック追加
