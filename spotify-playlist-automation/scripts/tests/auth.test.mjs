// scripts/auth.mjs の waitForCallback を固定するテスト。
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readCredentials, waitForCallback } from "../auth.mjs";

/** 待ち受けを始めるまで待ってから、そのポートの path へ GET し、ステータスコードを返す。 */
function start(opts) {
  let request;
  const listening = new Promise((r) => { opts.onListening = r; });
  const done = waitForCallback({ port: 0, ...opts });
  // The tests assert on done after the request returns; mark it handled now so an early rejection is not reported as unhandled.
  done.catch(() => {});
  request = (p) => listening.then((port) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: p, agent: false }, (res) => { res.resume(); resolve(res.statusCode); }).on("error", reject);
  }));
  return { done, request };
}

// INV-SP-01..03 use a timer that never fires, so a missing finish() would hang; the 2s test timeout turns that into a failure.

/** 呼ばれた clearTimer の引数を記録する偽のタイマー。setTimer は発火しない印を返す。 */
function fakeTimers() {
  const cleared = [];
  return { cleared, setTimer: () => "TIMER", clearTimer: (t) => cleared.push(t) };
}

test("INV-SP-01: 正しい state のコールバックで認可コードを渡して解決し、タイマーを解除する", { timeout: 2000 }, async () => {
  // 解除し忘れると、認証が済んでもプロセスがタイムアウト（5分）まで残る。
  const timers = fakeTimers();
  const codes = [];
  const { done, request } = start({ state: "s1", onCode: async (c) => { codes.push(c); }, ...timers });
  assert.equal(await request("/callback?code=abc&state=s1"), 200);
  await done;
  assert.deepEqual(codes, ["abc"]);
  assert.deepEqual(timers.cleared, ["TIMER"]);
});

test("INV-SP-02: state が合わないコールバックはタイムアウトを待たずに失敗し、タイマーを解除する", { timeout: 2000 }, async () => {
  // 以前は 400 を返すだけで Promise が決着せず、5分後にタイムアウトとして失敗していた。
  const timers = fakeTimers();
  let called = false;
  const { done, request } = start({ state: "s1", onCode: async () => { called = true; }, ...timers });
  assert.equal(await request("/callback?code=abc&state=other"), 400);
  await assert.rejects(done, /State mismatch/);
  assert.equal(called, false);
  assert.deepEqual(timers.cleared, ["TIMER"]);
});

test("INV-SP-03: トークン交換の失敗は 500 を返して失敗し、タイマーを解除する", { timeout: 2000 }, async () => {
  const timers = fakeTimers();
  const { done, request } = start({ state: "s1", onCode: async () => { throw new Error("bad grant"); }, ...timers });
  assert.equal(await request("/callback?code=abc&state=s1"), 500);
  await assert.rejects(done, /bad grant/);
  assert.deepEqual(timers.cleared, ["TIMER"]);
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
