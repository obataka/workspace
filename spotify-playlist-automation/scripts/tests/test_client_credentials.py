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


def test_refresh_uses_environment_credentials(monkeypatch):
    # 期限切れトークンの更新に、環境変数の資格情報が渡ること。
    monkeypatch.setenv("SPOTIFY_CLIENT_ID", "env-id")
    monkeypatch.setenv("SPOTIFY_CLIENT_SECRET", "env-secret")
    monkeypatch.setattr(create_spotify_playlist, "load_tokens", lambda: {"expiresAt": 0, "refreshToken": "r"})
    seen = []
    def fake_refresh(*args, **kwargs):
        seen.append(args + tuple(kwargs.values()))
        raise RuntimeError("stop")
    monkeypatch.setattr(create_spotify_playlist, "refresh_token", fake_refresh)
    with pytest.raises(RuntimeError):
        create_spotify_playlist.get_spotify_client()
    assert any("env-id" in a and "env-secret" in a for a in seen)


def test_dotenv_file_is_not_read(monkeypatch, tmp_path):
    # .env に値があっても、環境変数が空なら拾わずに終了すること。
    (tmp_path / ".env").write_text("SPOTIFY_CLIENT_ID=x\nSPOTIFY_CLIENT_SECRET=y\n")
    monkeypatch.chdir(tmp_path)
    with pytest.raises(SystemExit):
        create_spotify_playlist.load_client_credentials({})
