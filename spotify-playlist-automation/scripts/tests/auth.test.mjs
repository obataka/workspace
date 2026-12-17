// scripts/auth.mjs の waitForCallback を固定するテスト。
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { readCredentials, waitForCallback, listenTarget } from "../auth.mjs";

/** waitForCallback を始め、結果の Promise（done）と、待ち受けたポートの path へ GET してステータスコードを返す request を返す。 */
function start(opts) {
  const listening = new Promise((r) => { opts.onListening = r; });
  const done = waitForCallback({ port: 0, ...opts });
  // The tests assert on done after the request returns; mark it handled now so an early rejection is not reported as unhandled.
  done.catch(() => {});
  const request = (p) => listening.then((port) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: p, agent: false }, (res) => { res.resume(); resolve(res.statusCode); }).on("error", reject);
  }));
  return { done, request };
}

// INV-SP-01..03 use a timer that never fires, so a missing finish() would hang; the 2s test timeout turns that into a failure.

/** グローバルの clearTimeout 呼び出しを記録する（元の clearTimeout も呼ぶので、実タイマーは実際に解除される）。 */
function spyClearTimeout() {
  return mock.method(globalThis, "clearTimeout");
}

test("INV-SP-01: 正しい state のコールバックで認可コードを渡して解決し、タイマーを解除する", { timeout: 2000 }, async () => {
  // 解除し忘れると、認証が済んでもプロセスがタイムアウト（5分）まで残る。
  const clear = spyClearTimeout();
  const codes = [];
  const { done, request } = start({ state: "s1", onCode: async (c) => { codes.push(c); } });
  assert.equal(await request("/callback?code=abc&state=s1"), 200);
  await done;
  assert.deepEqual(codes, ["abc"]);
  assert.equal(clear.mock.callCount(), 1);
  clear.mock.restore();
});

test("INV-SP-02: state が合わないコールバックはタイムアウトを待たずに失敗し、タイマーを解除する", { timeout: 2000 }, async () => {
  // 以前は 400 を返すだけで Promise が決着せず、5分後にタイムアウトとして失敗していた。
  const clear = spyClearTimeout();
  let called = false;
  const { done, request } = start({ state: "s1", onCode: async () => { called = true; } });
  assert.equal(await request("/callback?code=abc&state=other"), 400);
  await assert.rejects(done, /State mismatch/);
  assert.equal(called, false);
  assert.equal(clear.mock.callCount(), 1);
  clear.mock.restore();
});

test("INV-SP-03: トークン交換の失敗は 500 を返して失敗し、タイマーを解除する", { timeout: 2000 }, async () => {
  const clear = spyClearTimeout();
  const { done, request } = start({ state: "s1", onCode: async () => { throw new Error("bad grant"); } });
  assert.equal(await request("/callback?code=abc&state=s1"), 500);
  await assert.rejects(done, /bad grant/);
  assert.equal(clear.mock.callCount(), 1);
  clear.mock.restore();
});

test("INV-SP-04: コールバックが来なければタイムアウトで失敗する", async () => {
  const { done } = start({ state: "s1", onCode: async () => {}, timeoutMs: 30 });
  await assert.rejects(done, /タイムアウト/);
});

test("INV-SP-05: 資格情報は環境変数から読み、リダイレクト URI は省略時に既定値を使う", () => {
  // .env ファイルではなく、secret-run が渡す環境変数から読む。
  assert.deepEqual(readCredentials({ SPOTIFY_CLIENT_ID: "id", SPOTIFY_CLIENT_SECRET: "sec" }), {
    clientId: "id", clientSecret: "sec", redirectUri: "http://127.0.0.1:3000/callback",
  });
  assert.equal(readCredentials({ SPOTIFY_CLIENT_ID: "id", SPOTIFY_CLIENT_SECRET: "sec", SPOTIFY_REDIRECT_URI: "http://127.0.0.1:4000/cb" }).redirectUri, "http://127.0.0.1:4000/cb");
});

test("INV-SP-06: クライアント ID か Secret が無ければ認可を始める前に失敗する", () => {
  assert.throws(() => readCredentials({ SPOTIFY_CLIENT_ID: "id" }), /SPOTIFY_CLIENT_SECRET/);
  assert.throws(() => readCredentials({ SPOTIFY_CLIENT_SECRET: "sec" }), /SPOTIFY_CLIENT_ID/);
});

/** 指定ポートへ接続を試み、接続できたかを返す。 */
function canConnect(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.on("connect", () => { s.destroy(); resolve(true); });
    s.on("error", () => resolve(false));
  });
}

test("INV-SP-07: 終わったらサーバーを閉じ、同じポートへ接続できなくなる", { timeout: 2000 }, async () => {
  let port;
  const done = waitForCallback({ port: 0, state: "s2", onCode: async () => {}, onListening: (p) => { port = p; } });
  while (port === undefined) await new Promise((r) => setTimeout(r, 5));
  assert.equal(await canConnect(port), true);
  await new Promise((r) => http.get({ host: "127.0.0.1", port, path: "/callback?code=x&state=s2", agent: false }, (res) => { res.resume(); r(); }));
  await done;
  assert.equal(await canConnect(port), false);
});

test("INV-SP-08: 上書きしたパスのコールバックを受け取り、それ以外のパスは 404", { timeout: 2000 }, async () => {
  const codes = [];
  const { done, request } = start({ state: "s1", path: "/cb", onCode: async (c) => { codes.push(c); } });
  assert.equal(await request("/callback?code=abc&state=s1"), 404);
  assert.equal(await request("/cb?code=abc&state=s1"), 200);
  await done;
  assert.deepEqual(codes, ["abc"]);
});

test("INV-SP-09: リダイレクト URI からホスト・ポート・パスを取り出す（ポート省略は 80）", () => {
  assert.deepEqual(listenTarget("http://127.0.0.1:4000/cb"), { host: "127.0.0.1", port: 4000, path: "/cb" });
  assert.equal(listenTarget("http://127.0.0.1/cb").port, 80);
});

test("INV-SP-10: 待ち受けに失敗（ポート使用中）したら reject する", { timeout: 2000 }, async () => {
  const blocker = net.createServer().listen(0, "127.0.0.1");
  await new Promise((r) => blocker.on("listening", r));
  const { port } = blocker.address();
  try {
    await assert.rejects(waitForCallback({ state: "s", port, onCode: async () => {} }), /EADDRINUSE/);
  } finally { blocker.close(); }
});
