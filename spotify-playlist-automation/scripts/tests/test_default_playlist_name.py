"""プレイリスト名を省略したときの既定名を固定するテスト。"""

import create_playlist
import create_spotify_playlist


def test_youtube_default_matches_spotify_default():
    # YouTube Music 版の既定名が綴り違い（Guiter）だと、名前を省略した実行で既存のプレイリストが見つからない。
    # 両方の追加先で同じ既定名になっていることを確かめる。
    assert create_playlist.DEFAULT_PLAYLIST_NAME == "From Guitar Magazine"
    assert create_spotify_playlist.DEFAULT_PLAYLIST_NAME == "From Guitar Magazine"
