# workspace の教訓（このリポジトリ固有）

## story-review の取り込みの後に life-os-sync を送らなかった（2026-12-17）

### 何が起きたか
- ストーリー3本を通して進めた（プロファイル Solo）。iOS アプリ2つの統合／README の照合と追加／spotify-playlist-automation の不具合3件の3本で、どれも story-review の戻り値 `headSha` を `git merge --ff-only` で取り込み、verify を通して `main` へマージした。しかし `node ~/.claude/tools/life-os-sync.mjs --kind story-review ...` を一度も呼ばなかった
- このリポジトリには opt-in のファイル（`.specify/memory/life-os-sync`）があり、呼んでいれば送られていた。ツールの不具合や設定の不足ではない
- ユーザーに「LIFE_OS に進捗を都度伝えていないのはなぜか」と聞かれて気づき、3行をまとめて後から送った。inbox の日付とブランチの欄は、ストーリーが終わった時点ではなく、送った時点（12/17・`main`）で記録された。2・3行目は、1行目の通知で事務用の pane が作業中だったため、通知だけが飛ばされた（`notify skipped (pane busy)`）

### なぜ起きたか
- 取り込みの後の作業を「verify → マージ → 報告」と覚えていて、`rules/workflow.md` §4-1 の「取り込みの後に進捗を1行送る」が抜けた
- story-review の戻り値にもマージの手順にも、この1行を思い出させるものが無い

### 回避策
- このリポジトリでは、`headSha` を取り込んで verify が通ったら、マージより**先に** life-os-sync を1回呼ぶ（Solo は④の取り込み後）
- 1つのセッションで複数のストーリーを進めるときは、ストーリーごとに送る。まとめて後から送ると、日付とブランチの欄が実際とずれる
