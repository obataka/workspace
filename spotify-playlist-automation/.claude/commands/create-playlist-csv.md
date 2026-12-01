---
description: input/フォルダの画像からアーティスト・アルバム名を抽出してoutput/playlist.csvを生成する
---

以下の手順でinput/フォルダの画像からCSVを生成してください。

## 手順

### 1. input/ フォルダの確認

- `input/` フォルダに画像ファイル（.jpg / .jpeg / .png / .gif / .webp）が存在するか確認する
- 画像がない場合はその旨を報告して処理を中断する

### 2. スクリプトの実行

以下のコマンドを実行する:

```bash
python3 scripts/run.py --extract-only
```

### 3. 完了報告

実行結果をもとに以下を報告する:
- 処理した画像ファイル数
- 抽出されたアルバム数
- 出力先ファイルパス（`output/playlist.csv`）
- 次のステップの案内（`/add-playlist-from-csv` でプレイリストに追加できる旨）
