#!/usr/bin/env python3
"""
Read artist/album pairs from output/playlist.csv and add tracks to an existing YouTube Music playlist.
Requires ytmusicapi browser authentication (browser.json in project root).
"""

import csv
import sys
from pathlib import Path

from ytmusicapi import YTMusic

SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
OUTPUT_CSV = PROJECT_DIR / "output" / "playlist.csv"
BROWSER_JSON = PROJECT_DIR / "browser.json"
# Same default as create_spotify_playlist.py, so omitting the name targets the same playlist on either service.
DEFAULT_PLAYLIST_NAME = "From Guitar Magazine"


def load_pairs(csv_path: Path) -> list[tuple[str, str]]:
    pairs = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            artist = row.get("artist", "").strip()
            album = row.get("album", "").strip()
            if artist and album:
                pairs.append((artist, album))
    return pairs


def find_playlist(yt: YTMusic, name: str) -> str | None:
    playlists = yt.get_library_playlists(limit=50)
    for pl in playlists:
        if pl["title"].strip() == name.strip():
            return pl["playlistId"]
    return None


def search_album_tracks(yt: YTMusic, artist: str, album: str) -> list[str]:
    query = f"{artist} {album}"
    results = yt.search(query, filter="albums", limit=3)
    if not results:
        print(f"    アルバムが見つかりません: {artist} - {album}", file=sys.stderr)
        return []

    browse_id = results[0].get("browseId")
    if not browse_id:
        print(f"    browseIdなし: {artist} - {album}", file=sys.stderr)
        return []

    try:
        album_info = yt.get_album(browse_id)
    except Exception as e:
        print(f"    アルバム取得エラー ({artist} - {album}): {e}", file=sys.stderr)
        return []

    return [t["videoId"] for t in album_info.get("tracks", []) if t.get("videoId")]


def main():
    """
    CSV を読み込み、YouTube Music の既存プレイリストにアルバムのトラックを追加する。

    :raises SystemExit: 認証ファイル・CSV・プレイリストが見つからない場合
    """
    playlist_name = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_PLAYLIST_NAME

    if not BROWSER_JSON.exists():
        print(f"エラー: 認証ファイルが見つかりません: {BROWSER_JSON}")
        sys.exit(1)

    if not OUTPUT_CSV.exists():
        print(f"エラー: CSVファイルが見つかりません: {OUTPUT_CSV}")
        sys.exit(1)

    pairs = load_pairs(OUTPUT_CSV)
    if not pairs:
        print("エラー: CSVにデータがありません")
        sys.exit(1)

    print(f"{len(pairs)} 件のアルバムを処理します...")

    yt = YTMusic(str(BROWSER_JSON))

    # 既存プレイリストを検索
    print(f"\nプレイリスト検索中: 「{playlist_name}」")
    playlist_id = find_playlist(yt, playlist_name)
    if not playlist_id:
        print(f"エラー: プレイリスト「{playlist_name}」が見つかりません")
        print("YouTube Music のライブラリにあるプレイリスト名を確認してください")
        sys.exit(1)
    print(f"  → 見つかりました (ID: {playlist_id})")

    # アルバムのトラックを収集
    all_video_ids: list[str] = []
    found_count = 0
    for artist, album in pairs:
        print(f"\n  検索中: {artist} - {album}")
        video_ids = search_album_tracks(yt, artist, album)
        if video_ids:
            print(f"    → {len(video_ids)} トラック追加予定")
            all_video_ids.extend(video_ids)
            found_count += 1
        else:
            print(f"    → スキップ")

    if not all_video_ids:
        print("\nエラー: 追加できるトラックが見つかりませんでした")
        sys.exit(1)

    # プレイリストにトラックを追加
    print(f"\nプレイリスト「{playlist_name}」に {len(all_video_ids)} トラックを追加中...")
    yt.add_playlist_items(playlist_id, all_video_ids)

    print(f"\n完了!")
    print(f"  アルバム数: {found_count} / {len(pairs)}")
    print(f"  追加トラック数: {len(all_video_ids)}")
    print(f"  URL: https://music.youtube.com/playlist?list={playlist_id}")


if __name__ == "__main__":
    main()
