# Goldfish Review Report: Stage 7 (Critic Review)

**Target:** `/Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md` (`Lines 1-235`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-structural` | completed |
| `egm-style` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. [ハイブリッド再生における同時通信の帯域競合とホットスワップ時の非同期ズレ・障害時フォールバック未定義] - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 133-137`, `Lines 155-170` (`### 2. 主要コンポーネントの責務 - 3. PlaybackEngine`, `### 3. データフロー図`)
* **Discrepancy Description**: 未キャッシュファイルの再生開始時に、`AVPlayer` によるリモート一時URLストリーミングと `URLSessionDownloadTask` によるバックグラウンド全体ダウンロードを同時に開始する設計になっていますが、以下の3つのリスクとエッジケースに対する緩和策が定義されていません。
  1. **帯域競合**: モバイル回線等の低速環境下で、並行ダウンロードタスクがネットワーク帯域を占有し、`AVPlayer` のストリーミング再生がバッファ枯渇（再生開始遅延や音途切れ）を起こすリスク。
  2. **ホットスワップ時の再生位置ズレと操作競合**: `replaceCurrentItem(with: localItem)` 実行時、ユーザーがシークバーをドラッグ中である場合や、非同期 `seek` 完了までのタイムラグ中に再生が進行した場合に、音声の一瞬の飛び・巻き戻りが発生するリスク。
  3. **ダウンロード失敗・一時URL期限切れ時の挙動**: バックグラウンドダウンロードがネットワークエラーで失敗した場合にストリーミング再生をそのまま継続するのか、また一時URLの有効期限（4時間）超過時にどう再取得するのかが未定義です。
* **Rationale & Recommendation**:
  1. `URLSessionTask.priority` を低優先度（例: `URLSessionTask.lowPriority`）に設定するか、`AVPlayer` の再生開始（最初のバッファリング完了）を確認してからバックグラウンドダウンロードを開始する制御を明記してください。
  2. ホットスワップ（`switchToLocalFile`）は「ユーザーがシーク操作中でないこと」を条件とし、差し替え直前の最新 `currentTime` へシーク完了したコールバック内でアトミックにアイテムを置換する手順を明記してください。
  3. バックグラウンドダウンロード失敗時はストリーミング再生を中断せず継続し、次回再生時に再試行するフォールバック方針を定義してください。

### 2. [ローカルキャッシュの容量上限（Storage Quota）および端末空き容量不足時の保護機構の欠如] - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 32-35`, `Lines 129-132`, `Lines 230-233` (`## Goals`, `### 2. 主要コンポーネントの責務 - 2. AudioCacheManager`, `## Non-Functional Requirements`)
* **Discrepancy Description**: キャッシュ保存先に `Application Support/AudioCache/`（`isExcludedFromBackup = true`）を採用し、OSによる自動パージを防止していますが、ローカルキャッシュ全体の最大容量上限（または端末の空き容量チェック）が定義されていません。対象Dropboxフォルダ内に大量の長尺MP3ファイルが存在し、ユーザーがDropbox上からファイルを削除せずに順次再生し続けた場合、キャッシュが際限なく蓄積して端末ストレージを枯渇させるリスクがあります。
* **Rationale & Recommendation**: 端末の空き容量チェック（例：空き容量が一定閾値以下の場合は新規キャッシュ保存をスキップしてストリーミング再生のみとする、または古いキャッシュからLRU方式で自動パージする上限設定を設ける）およびディスク容量不足エラー（`NSFileWriteOutOfSpaceError`）発生時に `.part` ファイルを確実に破棄してストリーミング再生へフォールバックする緩和策を追加してください。

### 3. [ドキュメント標準で要求される「Risks & Mitigations（リスクと緩和策）」セクションの欠落] - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-design`
* **Affected Scope:** `Lines 225-235` (`## Non-Functional Requirements`)
* **Discrepancy Description**: 参照標準 `feature-spec-standard.md` の「Risks & Limits」および「Requirements」では、仕様の制約、潜在的な障害モード、セキュリティ影響、スケーラビリティ限界とそれらの緩和策（`Risks & Mitigations`）を明示的に定義することが必須とされています。現在 `## Non-Functional Requirements` は存在しますが、ネットワーク切断・Dropbox APIレート制限・ホットスワップ競合・ストレージ上限といった障害モードと緩和策を体系化した `Risks & Mitigations` セクション（またはサブセクション）が存在しません。
* **Rationale & Recommendation**: `## Non-Functional Requirements` の直後（または同セクション内）に `## Risks & Mitigations`（または `### Risks & Mitigations`）を追加し、主要リスク（同時通信の帯域競合、ホットスワップ時の位置ズレ、ストレージ容量上限、Dropbox APIエラー/オフライン時の挙動）とそれぞれの緩和策を明記してください。

### 4. [キャッシュファイル命名規則におけるDropbox上でのファイル名変更（リネーム）耐性とAPIエンドポイント記述の曖昧さ] - Severity: Nit
* **Reviewer Lens:** `egm-design`, `egm-style`
* **Affected Scope:** `Lines 123-128`, `Lines 131-132` (`### 2. 主要コンポーネントの責務 - 1. DropboxAPIClient & 2. AudioCacheManager`)
* **Discrepancy Description**:
  1. Line 126 でキャッシュ保存用ダウンロードについて「`POST /2/files/download`（または一時URLからの直接GET）」と2つの方式が併記されており、Line 136 の一時URL再利用方式とどちらを正とするのか曖昧です。
  2. Line 131 でローカルキャッシュのファイル名を `<sanitized_id>_<filename>.mp3` としていますが、Dropbox上で同一ファイル（同一 `fileId`）がリネームされた場合、`fileId` は同じでも `<filename>` が変わるため、キャッシュ判定や削除処理で不整合が生じる可能性があります。
* **Rationale & Recommendation**:
  1. Line 126 の記述を、Line 136 と整合するように「`get_temporary_link` で取得した一時URLに対する `URLSessionDownloadTask` での直接GET（APIリクエスト数の節約と一時URLの再利用）」に統一してください。
  2. ローカルキャッシュの保存ファイル名は Dropbox の不変な `fileId` のみに依存する `<sanitized_id>.mp3`（ダウンロード中は `<sanitized_id>.part`）に単純化するか、`fileId` プレフィックスのみで検索・削除を行う仕様を明記してください。

### 5. [絶対的・誇張的な表現（Hyperbole）の客観的・定量的な記述への修正] - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Line 32`, `Line 150`, `Lines 231-232` (`## Goals`, `### 2. 主要コンポーネントの責務 - 4. PlaybackStateStore`, `## Non-Functional Requirements`)
* **Discrepancy Description**: 「確実に完全消去すること」（Line 32）、「アプリ強制終了時でも再生位置を失わない設計とします」（Line 150）、「iCloudバックアップ容量を一切消費しないことを保証する」（Line 231）、「ストレージリークをゼロにする」（Line 232）など、技術文書として証明困難な絶対表現が使われています。特に Line 150 の再生中タイマーは5秒周期であるため、クラッシュやOSによる強制終了時には最大5秒間の再生位置巻き戻りが発生します。
* **Rationale & Recommendation**: 誇張表現を排し、「アプリ強制終了時でも再生位置の消失を最大5秒以内に抑える設計とします」「`isExcludedFromBackup = true` を設定し、iCloudバックアップ対象から除外する」「確定済みの `.mp3` だけでなく `.part` 一時ファイルおよびレジューム位置データも削除対象に含める」といった客観的・事実ベースの記述に修正してください。

### 6. [インライン丸数字（①〜⑤）によるリスト表記のフォーマット不統一] - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `Line 150` (`### 2. 主要コンポーネントの責務 - 4. PlaybackStateStore`)
* **Discrepancy Description**: Line 150 において、保存タイミングの5つの契機が段落内の丸数字（①〜⑤）で列挙されており、他のセクション（Lines 33-35 や Lines 135-137）の Markdown 番号付きリスト表記とスタイルが不統一です。
* **Rationale & Recommendation**: 環境依存文字である丸数字（①〜⑤）を避け、標準的な Markdown の箇条書きまたは番号付きリスト（または `(1)`〜`(5)`）に統一してください。
