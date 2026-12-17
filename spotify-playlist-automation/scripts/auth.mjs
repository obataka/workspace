#!/usr/bin/env node
import fs from "fs/promises";
import path from "path";
import os from "os";
import crypto from "crypto";
import http from "http";
import { fileURLToPath } from "url";

const TOKEN_FILE = path.join(os.homedir(), ".spotify-mcp", "tokens.json");
const TIMEOUT_MS = 5 * 60 * 1000;

const SCOPES = [
  "user-read-private", "user-read-email",
  "user-read-playback-state", "user-modify-playback-state",
  "user-read-currently-playing", "playlist-read-private",
  "playlist-read-collaborative", "playlist-modify-public",
  "playlist-modify-private", "user-library-read", "user-library-modify",
  "user-top-read", "user-read-recently-played",
  "user-follow-read", "user-follow-modify",
].join(" ");

/**
 * ローカルでコールバックを1回だけ受け取り、認可コードを onCode に渡す。
 * 成功・state 不一致・onCode の失敗・タイムアウトのどれで終わってもタイマーを解除してサーバーを閉じる
 * （解除しないと、認証が済んでもプロセスがタイムアウトまで残るため）。
 * @param {object} opts
 * @param {string} opts.state 認可リクエストに付けた state。一致しないコールバックは即座に失敗にする
 * @param {number} opts.port 待ち受けるポート（0 なら空いているポート）
 * @param {(code: string) => Promise<void>} opts.onCode 認可コードを受け取る処理。投げた例外は失敗として返す
 * @param {number} [opts.timeoutMs] コールバックを待つ上限
 * @param {(port: number) => void} [opts.onListening] 待ち受けを始めたときに実際のポートで呼ばれる
 * @param {typeof setTimeout} [opts.setTimer] テストでタイマーを差し替えるための口
 * @param {typeof clearTimeout} [opts.clearTimer] 同上
 * @returns {Promise<void>} onCode が成功したら解決し、それ以外は reject する
 */
export function waitForCallback({ state, port, onCode, timeoutMs = TIMEOUT_MS, onListening, setTimer = setTimeout, clearTimer = clearTimeout }) {
  return new Promise((resolve, reject) => {
    let timer;
    const server = http.createServer(async (req, res) => {
      if (!req.url?.startsWith("/callback")) {
        res.writeHead(404); res.end(); return;
      }
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.searchParams.get("state") !== state) {
        res.writeHead(400); res.end("State mismatch");
        finish(new Error("State mismatch"));
        return;
      }
      try {
        await onCode(url.searchParams.get("code"));
      } catch (e) {
        res.writeHead(500); res.end("Token error: " + e.message);
        finish(e);
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<h1>✓ 認証成功！</h1><p>このウィンドウを閉じてください。</p>");
      finish();
    });

    /** タイマーを解除してサーバーを閉じ、結果を一度だけ返す。 */
    function finish(error) {
      clearTimer(timer);
      server.close();
      if (error) reject(error); else resolve();
    }

    server.listen(port, "127.0.0.1", () => onListening?.(server.address().port));
    timer = setTimer(() => finish(new Error("タイムアウト")), timeoutMs);
  });
}

/**
 * 認可コードをトークンに交換し、~/.spotify-mcp/tokens.json に保存する。
 * @param {string} code 認可コード
 * @param {{clientId: string, clientSecret: string, redirectUri: string}} creds
 * @throws {Error} トークンが返らなかった場合（応答の本文を含む）
 */
async function exchangeAndSave(code, { clientId, clientSecret, redirectUri }) {
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Authorization": `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const tokens = await tokenRes.json();
  if (!tokens.access_token) throw new Error(JSON.stringify(tokens));

  const tokenData = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  };
  await fs.mkdir(path.dirname(TOKEN_FILE), { recursive: true, mode: 0o700 });
  await fs.writeFile(TOKEN_FILE, JSON.stringify(tokenData, null, 2), { mode: 0o600 });
  console.log("✓ トークンを保存しました:", TOKEN_FILE);
}

/**
 * .env から資格情報を読み、ブラウザで Spotify の認可を行ってトークンを保存する。
 */
async function main() {
  // Load .env manually
  const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../.env");
  const envContent = await fs.readFile(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const [key, ...rest] = line.split("=");
    if (key && rest.length) process.env[key.trim()] = rest.join("=").trim();
  }
  const creds = {
    clientId: process.env.SPOTIFY_CLIENT_ID,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    redirectUri: process.env.SPOTIFY_REDIRECT_URI,
  };

  const state = crypto.randomBytes(16).toString("hex");
  const authUrl =
    `https://accounts.spotify.com/authorize?` +
    `client_id=${creds.clientId}&response_type=code&redirect_uri=${encodeURIComponent(creds.redirectUri)}` +
    `&scope=${encodeURIComponent(SCOPES)}&state=${state}`;

  console.log("\n以下のURLをブラウザで開いて Spotify にログインしてください:\n");
  console.log(authUrl);
  console.log("\nブラウザで認証後、自動的にトークンが保存されます...\n");

  await waitForCallback({
    state,
    port: Number(new URL(creds.redirectUri).port),
    onCode: (code) => exchangeAndSave(code, creds),
    onListening: (port) => {
      console.log(`コールバック待機中 (http://127.0.0.1:${port})...`);
      // macOS: ブラウザを自動で開く
      import("child_process").then(({ spawn }) => spawn("open", [authUrl], { shell: false }));
    },
  });
}

// Run only when executed directly, so tests can import waitForCallback without starting a login.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
