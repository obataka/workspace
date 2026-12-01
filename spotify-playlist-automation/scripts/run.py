#!/usr/bin/env python3
"""
Orchestrator: run extract.py then create_playlist.py.
Usage: python3 run.py [--extract-only] [--playlist-only]
"""

import subprocess
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
EXTRACT = SCRIPT_DIR / "extract.py"
CREATE_SPOTIFY = SCRIPT_DIR / "create_spotify_playlist.py"
CREATE_YOUTUBE = SCRIPT_DIR / "create_playlist.py"  # YouTube Music（--youtube フラグで使用）
INPUT_DIR = PROJECT_DIR / "input"

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def run(script: Path, extra_args: list[str] | None = None):
    """
    指定スクリプトをサブプロセスで実行する。

    :param script: 実行するスクリプトのパス
    :param extra_args: スクリプトに渡す追加引数
    """
    print(f"\n{'='*50}")
    print(f"実行: {script.name}")
    print("="*50)
    cmd = [sys.executable, str(script)] + (extra_args or [])
    result = subprocess.run(cmd)
    if result.returncode != 0:
        print(f"\nエラー: {script.name} が失敗しました (exit code {result.returncode})")
        sys.exit(result.returncode)


def clear_input():
    images = [p for p in INPUT_DIR.iterdir() if p.suffix.lower() in IMAGE_EXTENSIONS]
    for f in images:
        f.unlink()
    print(f"\ninput/ を空にしました ({len(images)} ファイル削除)")


def main():
    """
    スクリプト全体のエントリーポイント。引数を解析して処理を振り分ける。

    Usage:
        run.py [--extract-only] [--playlist-only] [--youtube] [playlist_name]

    デフォルトは Spotify。--youtube を指定すると YouTube Music に追加する。
    """
    args = sys.argv[1:]
    extract_only = "--extract-only" in args
    playlist_only = "--playlist-only" in args
    youtube = "--youtube" in args
    positional = [a for a in args if not a.startswith("--")]
    playlist_name = positional[0] if positional else None

    if extract_only and playlist_only:
        print("エラー: --extract-only と --playlist-only は同時に指定できません")
        sys.exit(1)

    if not playlist_only:
        run(EXTRACT)

    if not extract_only:
        create_script = CREATE_YOUTUBE if youtube else CREATE_SPOTIFY
        run(create_script, [playlist_name] if playlist_name else None)

    clear_input()
    print("\n全処理完了!")


if __name__ == "__main__":
    main()
