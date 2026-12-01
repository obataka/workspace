# Plan: プレイリスト追加スラッシュコマンドの作成

## Context

`output/playlist.csv` を手動編集して `python3 scripts/run.py --playlist-only` を実行するワークフローを、
スラッシュコマンド `/add-albums` から呼び出せるようにする。

## 方針

`~/.claude/commands/` が既存コマンド（`/note`, `/blog` 等）の配置場所。  
同様に、プロジェクトルートの `.claude/commands/add-albums.md` を作成する。  
→ Claude Code がプロジェクト内 `.claude/commands/` も自動検出するため、`/add-albums` として利用可能になる。

## 作成ファイル

**`.claude/commands/add-albums.md`**（1ファイルのみ）

## コマンド仕様

| 項目 | 内容 |
|---|---|
| コマンド名 | `/add-albums` |
| 引数 | `$ARGUMENTS`：アーティスト名とアルバム名のペアをカンマ区切りで指定（省略時は対話入力） |
| 入力例 | `/add-albums Radiohead OK Computer, Portishead Dummy` |

## コマンド動作フロー

1. `$ARGUMENTS` が空なら「追加するアルバムを教えてください（例：Radiohead OK Computer）」と尋ねる
2. 入力内容を `artist,album` の CSV 形式に変換し `output/playlist.csv` を**上書き**保存
3. `python3 scripts/run.py --playlist-only` を実行
4. 完了報告（追加アルバム数・トラック数・プレイリスト URL）

## 入力パース方針

- `アーティスト名 アルバム名` のペアを、改行またはカンマで複数指定可能
- 例：`Radiohead OK Computer\nPortishead Dummy`

## 検証方法

`.claude/commands/add-albums.md` 作成後、Claude Code セッションで `/add-albums` と入力し
コマンドが候補に表示されることを確認。
