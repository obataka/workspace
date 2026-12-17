#!/usr/bin/env python3
"""
Read artist/album pairs from output/playlist.csv and create a new Spotify playlist.
Requires Spotify OAuth tokens in ~/.spotify-mcp/tokens.json. The client credentials come from the
environment (run through scripts/with-secrets.sh), and are needed only to refresh an expiring token.
"""

import csv
import json
import os
import sys
import time
from pathlib import Path

import requests
import spotipy
from playlist_defaults import DEFAULT_PLAYLIST_NAME  # shared with create_playlist.py

SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
OUTPUT_CSV = PROJECT_DIR / "output" / "playlist.csv"
TOKENS_FILE = Path.home() / ".spotify-mcp" / "tokens.json"

SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token"


def load_client_credentials(environ=os.environ) -> tuple[str, str]:
    """
    環境変数から Spotify のクライアント ID と Secret を読む。

    :param environ: 環境変数（テストで差し替えるための引数）
    :returns: (client_id, client_secret)
    :raises SystemExit: どちらかが無い場合
    """
    client_id = environ.get("SPOTIFY_CLIENT_ID", "")
    client_secret = environ.get("SPOTIFY_CLIENT_SECRET", "")
    if not client_id or not client_secret:
        print("エラー: 環境変数 SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET がありません")
        print("scripts/with-secrets.sh 経由で実行してください（例: scripts/with-secrets.sh python3 scripts/run.py --playlist-only）")
        sys.exit(1)
    return client_id, client_secret


def load_tokens() -> dict:
    """
    ~/.spotify-mcp/tokens.json からトークンを読み込む。

    :returns: accessToken / refreshToken / expiresAt を含む辞書
    :raises SystemExit: ファイルが存在しない場合
    """
    if not TOKENS_FILE.exists():
        print(f"エラー: 認証トークンが見つかりません: {TOKENS_FILE}")
        print("node scripts/auth.mjs を実行して認証してください")
        sys.exit(1)
    with open(TOKENS_FILE) as f:
        return json.load(f)


def save_tokens(tokens: dict) -> None:
    """
    トークンを ~/.spotify-mcp/tokens.json に書き戻す。

    :param tokens: accessToken / refreshToken / expiresAt を含む辞書
    """
    TOKENS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(TOKENS_FILE, "w") as f:
        json.dump(tokens, f, indent=2)


def refresh_token(tokens: dict, client_id: str, client_secret: str) -> dict:
    """
    リフレッシュトークンを使ってアクセストークンを更新する。

    :param tokens: 現在のトークン辞書
    :param client_id: Spotify Client ID
    :param client_secret: Spotify Client Secret
    :returns: 更新されたトークン辞書
    :raises SystemExit: リフレッシュ失敗時
    """
    print("アクセストークンを更新中...")
    resp = requests.post(
        SPOTIFY_TOKEN_URL,
        data={
            "grant_type": "refresh_token",
            "refresh_token": tokens["refreshToken"],
        },
        auth=(client_id, client_secret),
    )
    if resp.status_code != 200:
        print(f"トークン更新エラー: {resp.text}")
        sys.exit(1)
    body = resp.json()
    new_tokens = {
        "accessToken": body["access_token"],
        "refreshToken": body.get("refresh_token", tokens["refreshToken"]),
        "expiresAt": int(time.time() * 1000) + body["expires_in"] * 1000,
    }
    save_tokens(new_tokens)
    print("トークン更新完了")
    return new_tokens


def get_spotify_client() -> spotipy.Spotify:
    """
    有効なアクセストークンで spotipy クライアントを返す。
    期限切れの場合は自動でリフレッシュする。

    :returns: 認証済みの spotipy.Spotify インスタンス
    """
    tokens = load_tokens()
    five_min_ms = 5 * 60 * 1000
    if tokens.get("expiresAt", 0) < time.time() * 1000 + five_min_ms:
        client_id, client_secret = load_client_credentials()
        tokens = refresh_token(tokens, client_id, client_secret)
    return spotipy.Spotify(auth=tokens["accessToken"])


def load_pairs(csv_path: Path) -> list[tuple[str, str]]:
    """
    CSV ファイルから (artist, album) のペアを読み込む。

    :param csv_path: CSV ファイルのパス
    :returns: (アーティスト名, アルバム名) のリスト
    """
    pairs = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            artist = row.get("artist", "").strip()
            album = row.get("album", "").strip()
            if artist and album:
                pairs.append((artist, album))
    return pairs


def search_album_tracks(sp: spotipy.Spotify, artist: str, album: str) -> list[str]:
    """
    Spotify でアルバムを検索し、トラック URI のリストを返す。

    :param sp: 認証済み spotipy クライアント
    :param artist: アーティスト名
    :param album: アルバム名
    :returns: Spotify トラック URI のリスト
    """
    results = sp.search(f"{artist} {album}", type="album", limit=3)
    items = results.get("albums", {}).get("items", [])
    if not items:
        print(f"    アルバムが見つかりません: {artist} - {album}", file=sys.stderr)
        return []

    album_id = items[0]["id"]
    try:
        tracks_result = sp.album_tracks(album_id)
    except Exception as e:
        print(f"    トラック取得エラー ({artist} - {album}): {e}", file=sys.stderr)
        return []

    uris = [t["uri"] for t in tracks_result.get("items", []) if t.get("uri")]
    return uris


def find_playlist(sp: spotipy.Spotify, name: str) -> str | None:
    """
    ユーザーのプレイリスト一覧から同名のプレイリストを検索する。

    :param sp: 認証済み spotipy クライアント
    :param name: 検索するプレイリスト名
    :returns: 見つかった場合はプレイリスト ID、なければ None
    """
    offset = 0
    while True:
        result = sp.current_user_playlists(limit=50, offset=offset)
        items = result.get("items", [])
        for pl in items:
            if pl.get("name", "").strip() == name.strip():
                return pl["id"]
        if result.get("next") is None:
            break
        offset += 50
    return None


def add_tracks_in_chunks(sp: spotipy.Spotify, playlist_id: str, uris: list[str]) -> None:
    """
    Spotify API の 100 件上限に対応し、100 件ずつ分割してトラックを追加する。

    :param sp: 認証済み spotipy クライアント
    :param playlist_id: 追加先プレイリスト ID
    :param uris: Spotify トラック URI のリスト
    """
    for i in range(0, len(uris), 100):
        chunk = uris[i : i + 100]
        sp.playlist_add_items(playlist_id, chunk)


def main() -> None:
    """
    スクリプトのエントリーポイント。CSV を読み込み Spotify にプレイリストを作成する。

    :raises SystemExit: 必要なファイルが存在しない場合や処理失敗時
    """
    playlist_name = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_PLAYLIST_NAME

    if not OUTPUT_CSV.exists():
        print(f"エラー: CSVファイルが見つかりません: {OUTPUT_CSV}")
        sys.exit(1)

    pairs = load_pairs(OUTPUT_CSV)
    if not pairs:
        print("エラー: CSVにデータがありません")
        sys.exit(1)

    print(f"{len(pairs)} 件のアルバムを処理します...")

    sp = get_spotify_client()

    # アルバムのトラックを収集
    all_uris: list[str] = []
    found_count = 0
    for artist, album in pairs:
        print(f"\n  検索中: {artist} - {album}")
        uris = search_album_tracks(sp, artist, album)
        if uris:
            print(f"    → {len(uris)} トラック追加予定")
            all_uris.extend(uris)
            found_count += 1
        else:
            print("    → スキップ")

    if not all_uris:
        print("\nエラー: 追加できるトラックが見つかりませんでした")
        sys.exit(1)

    # 既存プレイリストを検索、なければ新規作成
    print(f"\nプレイリスト検索中: 「{playlist_name}」")
    playlist_id = find_playlist(sp, playlist_name)
    if playlist_id:
        playlist_info = sp.playlist(playlist_id, fields="external_urls,tracks.total")
        playlist_url = playlist_info.get("external_urls", {}).get("spotify", f"https://open.spotify.com/playlist/{playlist_id}")
        existing_count = playlist_info.get("tracks", {}).get("total", 0)
        print(f"  → 既存プレイリストに追加します (現在 {existing_count} トラック)")
    else:
        print(f"  → 見つからないため新規作成します")
        # /me/playlists を直接呼ぶ（user_playlist_create は /users/{id}/playlists で403になる）
        playlist = sp._post("me/playlists", payload={"name": playlist_name, "public": True})
        playlist_id = playlist["id"]
        playlist_url = playlist.get("external_urls", {}).get("spotify", f"https://open.spotify.com/playlist/{playlist_id}")
        print(f"  → 作成完了 (ID: {playlist_id})")

    # トラックを追加
    print(f"\n{len(all_uris)} トラックを追加中...")
    add_tracks_in_chunks(sp, playlist_id, all_uris)

    print(f"\n完了!")
    print(f"  アルバム数: {found_count} / {len(pairs)}")
    print(f"  追加トラック数: {len(all_uris)}")
    print(f"  URL: {playlist_url}")


if __name__ == "__main__":
    main()
