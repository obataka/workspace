# プレイリスト追加スラッシュコマンド3種の作成

## A. System Interaction Flow

```
ユーザー
  │
  ├─ /add-playlist-from-input [name] ──→ run.py [name]
  │                                          ├─ extract.py（画像→CSV）
  │                                          ├─ create_playlist.py [name]（CSV→YTMusic）
  │                                          └─ clear_input()
  │
  ├─ /create-playlist-csv ─────────────→ run.py --extract-only
  │                                          └─ extract.py（画像→CSV）
  │
  └─ /add-playlist-from-csv [name] ───→ run.py --playlist-only [name]
                                             └─ create_playlist.py [name]（CSV→YTMusic）
```

## B. Responsibility Matrix

| ファイルパス | クラス/メソッド名 | 処理の目的・役割 | 相互作用する相手 |
| :--- | :--- | :--- | :--- |
| `scripts/run.py` | `run()` | サブプロセスでスクリプト実行（`extra_args` 追加） | `extract.py`, `create_playlist.py` |
| `scripts/run.py` | `main()` | positional引数でプレイリスト名を取得し転送 | `run()` |
| `.claude/commands/add-playlist-from-input.md` | - | 画像→CSV→YTMusic の全処理コマンド | `run.py` |
| `.claude/commands/create-playlist-csv.md` | - | 画像→CSV 抽出のみのコマンド | `run.py --extract-only` |
| `.claude/commands/add-playlist-from-csv.md` | - | CSV→YTMusic 追加のみのコマンド | `run.py --playlist-only` |

## C. Change Intent & Critical Points

**設計の意図:** スラッシュコマンドは Claude へのプロンプトとして動作するため、引数（`$ARGUMENTS`）の解釈・CSVの確認・実行・報告という一連のフローをコマンドファイル内に記述している。

**クリティカル・ポイント:**

1. **`run.py` のプレイリスト名転送** — 従来 `create_playlist.py` に引数が渡っていなかった。`positional` でフラグ以外の引数を取り出し `create_playlist.py` に転送するよう修正済み。

2. **`--playlist-only` でも `clear_input()` が実行される** — 元の実装通り。CSV起点でも `input/` の画像があれば削除される。意図的な動作であれば問題なし。

3. **プレイリスト名のデフォルト値** — `"From Guiter Magazine"`（Guitar のtypo）は `create_playlist.py:61` に定義されており、本修正では変更していない。
