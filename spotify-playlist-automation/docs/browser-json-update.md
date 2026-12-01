# YouTube Music browser.json 更新手順

## 概要

`ytmusicapi` の認証ファイル `browser.json` はブラウザのセッションに依存するため、
定期的に期限切れになる。期限切れになったら以下の手順で更新する。

---

## 手順

### 1. Chrome で YouTube Music を開く

- `https://music.youtube.com` にアクセスし、Googleアカウントでログインした状態にする

### 2. DevTools の Network タブでヘッダーを取得する

1. **DevTools を開く**: `⌘ + Option + I`
2. **「Network」タブ**を選択
3. フィルター欄に **`browse`** と入力
   - ⚠️ リロード直後は `browse` リクエストが表示されないことがある
   - その場合は YouTube Music の**「ライブラリ」や任意のプレイリスト**をクリックすると `browse` リクエストが発生する
4. `music.youtube.com/youtubei/v1/browse` というリクエストをクリック
5. 「**Headers**」→「**Request Headers**」セクションを**全選択してコピー**

### 3. ヘッダーをファイルに保存する

- ターミナルに直接ペーストすると**文字数制限で途中で切れる**ことがある
- 代わりに、テキストエディタ（VSCode など）にペーストして `/tmp/headers.txt` として保存する

### 4. ytmusicapi コマンドで browser.json を更新する

ターミナル（iTerm2 など）で以下を実行:

```bash
cd /Users/t-obara/workspace/workspace/spotify-playlist-automation
ytmusicapi browser --file browser.json < /tmp/headers.txt
```

- `< /tmp/headers.txt` でファイルから読み込むことで文字数制限を回避できる
- コマンドが正常終了すれば `browser.json` が更新される

### 5. browser.json の不正キーを除去する

`ytmusicapi browser` は稀にリクエストURLをキーとして誤って保存することがある。
そのままだと API リクエストが壊れて空レスポンスになるため、以下で除去する:

```bash
python3 -c "
import json
with open('browser.json') as f:
    d = json.load(f)
cleaned = {k: v for k, v in d.items() if not k.startswith('/')}
with open('browser.json', 'w') as f:
    json.dump(cleaned, f, indent=True)
print('完了')
"
```

### 6. 動作確認

```bash
python3 -c "
from ytmusicapi import YTMusic
yt = YTMusic('browser.json')
playlists = yt.get_library_playlists(limit=10)
print(f'プレイリスト数: {len(playlists)}')
for p in playlists:
    print(' -', p.get('title'))
"
```

プレイリストが表示されれば更新成功。

---

## トラブルシューティング

| 症状 | 原因 | 対処 |
|------|------|------|
| `cookie, x-goog-authuser` が missing エラー | 対象リクエストが未ログイン or 不適切 | `browse` リクエストを使う。ライブラリをクリックして発生させる |
| ペーストが途中で切れる | ターミナルの文字数制限 | `/tmp/headers.txt` に保存して `< ファイル` で渡す |
| プレイリストが0件で返る | browser.json に不正キーが混入 | 手順5のスクリプトで `/` 始まりのキーを除去する |
| `JSONDecodeError` | 上記と同じ | 同上 |
