# Plan: プレイリスト追加スラッシュコマンド3種の作成

## Context

スクショ画像や手動CSVからYouTube Musicプレイリストへ追加するワークフローを、
3つのスラッシュコマンドとして整備する。
併せて `run.py` がプレイリスト名を `create_playlist.py` に転送できていない点を修正する。

---

## 変更ファイル一覧

| ファイル | 種別 | 内容 |
|---|---|---|
| `scripts/run.py` | 修正 | プレイリスト名引数を受け取り `create_playlist.py` に転送 |
| `.claude/commands/add-playlist-from-input.md` | 新規 | `/add-playlist-from-input` コマンド |
| `.claude/commands/create-playlist-csv.md` | 新規 | `/create-playlist-csv` コマンド |
| `.claude/commands/add-playlist-from-csv.md` | 新規 | `/add-playlist-from-csv` コマンド |

---

## 1. `scripts/run.py` の修正

### 現状の問題
`run()` が `subprocess.run([sys.executable, str(script)])` と引数なしで呼ぶため、
`create_playlist.py` にプレイリスト名が渡せない。

### 修正方針

```python
def run(script: Path, extra_args: list[str] | None = None):
    cmd = [sys.executable, str(script)] + (extra_args or [])
    result = subprocess.run(cmd)
    ...

def main():
    args = sys.argv[1:]
    extract_only = "--extract-only" in args
    playlist_only = "--playlist-only" in args
    # フラグ以外の引数をプレイリスト名として取得
    positional = [a for a in args if not a.startswith("--")]
    playlist_name = positional[0] if positional else None

    if not playlist_only:
        run(EXTRACT)

    if not extract_only:
        run(CREATE, [playlist_name] if playlist_name else None)

    clear_input()
```

---

## 2. コマンド仕様

### `/add-playlist-from-input [プレイリスト名]`
- `input/` の画像を処理 → CSV生成 → YouTube Musicへ追加
- 実行: `python3 scripts/run.py [playlist_name]`
- 引数省略時はデフォルト名 `"From Guiter Magazine"` を使用

### `/create-playlist-csv`
- `input/` の画像からアーティスト・アルバムを抽出し `output/playlist.csv` を生成するのみ
- 実行: `python3 scripts/run.py --extract-only`
- 引数なし（プレイリスト名不要）

### `/add-playlist-from-csv [プレイリスト名]`
- `output/playlist.csv` の内容をYouTube Musicへ追加
- 実行: `python3 scripts/run.py --playlist-only [playlist_name]`
- 引数省略時はデフォルト名 `"From Guiter Magazine"` を使用

---

## 検証方法

1. `python3 scripts/run.py --playlist-only "My Playlist"` を直接実行し、プレイリスト名が渡ることを確認
2. Claude Code で `/add-playlist-from-input`、`/create-playlist-csv`、`/add-playlist-from-csv` が候補として表示されることを確認
