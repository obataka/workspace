"""Spotify の資格情報を環境変数から読むことを固定するテスト（.env ファイルは読まない）。"""

import pytest

import create_spotify_playlist


def test_reads_credentials_from_environment():
    # secret-run が渡す環境変数から読めること。
    env = {"SPOTIFY_CLIENT_ID": "id-123", "SPOTIFY_CLIENT_SECRET": "secret-456"}
    assert create_spotify_playlist.load_client_credentials(env) == ("id-123", "secret-456")


@pytest.mark.parametrize("env", [{}, {"SPOTIFY_CLIENT_ID": "id-123"}, {"SPOTIFY_CLIENT_SECRET": "s"}])
def test_missing_credentials_exit(env):
    # 片方でも無ければ、空の資格情報でトークン更新を試みずに終了すること。
    with pytest.raises(SystemExit):
        create_spotify_playlist.load_client_credentials(env)


def test_no_dotenv_path_remains():
    # .env を読む経路が残っていないこと（coding.md §13: 秘密は .env に置かない）。
    assert not hasattr(create_spotify_playlist, "ENV_FILE")
    assert not hasattr(create_spotify_playlist, "load_env")
