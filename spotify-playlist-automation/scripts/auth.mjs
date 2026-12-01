#!/usr/bin/env node
import fs from "fs/promises";
import path from "path";
import os from "os";
import crypto from "crypto";
import http from "http";
import { createRequire } from "module";

const require = createRequire(import.meta.url);

// Load .env manually
const envPath = path.join(path.dirname(new URL(import.meta.url).pathname), "../.env");
const envContent = await fs.readFile(envPath, "utf-8");
for (const line of envContent.split("\n")) {
  const [key, ...rest] = line.split("=");
  if (key && rest.length) process.env[key.trim()] = rest.join("=").trim();
}

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI;
const TOKEN_FILE = path.join(os.homedir(), ".spotify-mcp", "tokens.json");

const SCOPES = [
  "user-read-private", "user-read-email",
  "user-read-playback-state", "user-modify-playback-state",
  "user-read-currently-playing", "playlist-read-private",
  "playlist-read-collaborative", "playlist-modify-public",
  "playlist-modify-private", "user-library-read", "user-library-modify",
  "user-top-read", "user-read-recently-played",
  "user-follow-read", "user-follow-modify",
].join(" ");

const state = crypto.randomBytes(16).toString("hex");
const authUrl =
  `https://accounts.spotify.com/authorize?` +
  `client_id=${CLIENT_ID}&response_type=code&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&scope=${encodeURIComponent(SCOPES)}&state=${state}`;

console.log("\n以下のURLをブラウザで開いて Spotify にログインしてください:\n");
console.log(authUrl);
console.log("\nブラウザで認証後、自動的にトークンが保存されます...\n");

// macOS: ブラウザを自動で開く
import("child_process").then(({ spawn }) => {
  spawn("open", [authUrl], { shell: false });
});

// コールバックを受け取るローカルサーバー起動
await new Promise((resolve, reject) => {
  const server = http.createServer(async (req, res) => {
    if (!req.url?.startsWith("/callback")) {
      res.writeHead(404); res.end(); return;
    }
    const url = new URL(req.url, "http://127.0.0.1:3000");
    const code = url.searchParams.get("code");
    const returnedState = url.searchParams.get("state");

    if (returnedState !== state) {
      res.writeHead(400); res.end("State mismatch"); server.close(); return;
    }

    // code をトークンに交換
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
    });
    const creds = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${creds}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    const tokens = await tokenRes.json();
    if (!tokens.access_token) {
      res.writeHead(500); res.end("Token error: " + JSON.stringify(tokens));
      server.close(); reject(new Error(JSON.stringify(tokens))); return;
    }

    const tokenData = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Date.now() + tokens.expires_in * 1000,
    };
    await fs.mkdir(path.dirname(TOKEN_FILE), { recursive: true, mode: 0o700 });
    await fs.writeFile(TOKEN_FILE, JSON.stringify(tokenData, null, 2), { mode: 0o600 });

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<h1>✓ 認証成功！</h1><p>このウィンドウを閉じてください。</p>");
    server.close();
    console.log("✓ トークンを保存しました:", TOKEN_FILE);
    resolve();
  });

  server.listen(3000, "127.0.0.1", () => {
    console.log("コールバック待機中 (http://127.0.0.1:3000)...");
  });
  setTimeout(() => { server.close(); reject(new Error("タイムアウト")); }, 5 * 60 * 1000);
});
