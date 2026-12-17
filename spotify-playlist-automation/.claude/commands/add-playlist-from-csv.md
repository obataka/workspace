---
description: output/playlist.csvの内容をSpotifyプレイリストに追加する
---

以下の手順でoutput/playlist.csvからSpotifyにプレイリストを作成してください。

## 引数

プレイリスト名: $ARGUMENTS

## 手順

### 1. プレイリスト名の確認

- `$ARGUMENTS` にプレイリスト名が指定されている場合はそれを使用する
- 指定がない場合はデフォルト名 `"From Guitar Magazine"` を使用する
- 使用するプレイリスト名をチャットに表示してから処理を開始する

### 2. output/playlist.csv の確認

- `output/playlist.csv` が存在するか確認する
- 存在しない場合はその旨を報告して処理を中断する
- ファイルの内容（先頭数行）を表示してどのアルバムが対象か確認する

### 3. スクリプトの実行

以下のコマンドを実行する（プレイリスト名が指定されている場合は引数として渡す）。Spotify の資格情報はキーチェーンから渡すので、`scripts/with-secrets.sh` 経由で実行する:

```bash
# プレイリスト名あり
scripts/with-secrets.sh python3 scripts/run.py --playlist-only "<プレイリスト名>"

# プレイリスト名なし（デフォルト使用）
scripts/with-secrets.sh python3 scripts/run.py --playlist-only
```

- 資格情報が未登録でエラー（exit 3）になったら、ユーザーに README の「Spotify」の登録手順を案内して中断する（値を会話で受け取らない）

> **YouTube Music に追加したい場合**: `--youtube` フラグを追加する
> ```bash
> python3 scripts/run.py --playlist-only --youtube "<プレイリスト名>"
> ```

### 4. 完了報告

実行結果をもとに以下を報告する:
- 処理したアルバム数
- 追加されたトラック数
- 作成されたプレイリスト名とURL（Spotify）
