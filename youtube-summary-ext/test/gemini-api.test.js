// INV-US2-04〜08: Gemini API エンジン（gemini-api.js）の要求の形・キーの扱い・時間切れ・空の応答を固定する。
// fetch は差し替え、実際には通信しない。
import { test } from "node:test";
import assert from "node:assert";
import { summarize, testKey, MODEL } from "../src/background/engines/gemini-api.js";

const KEY = "test-key-SECRET-123";
const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

test("INV-US2-04: 使うモデルは gemini-3.5-flash-lite", () => {
  // gemini-4-hydrogen は混雑で 503 が続き、キーのテストすら通らなかった（2026-12-16 実測）。plan research R1 の代替へ替えた。
  assert.strictEqual(MODEL, "gemini-3.5-flash-lite");
});

/**
 * 受けた要求を記録し、決めた応答を返す偽の fetch。
 * @param {{status?: number, body?: any}} [response] 返す応答
 */
function fakeFetch({ status = 200, body = { candidates: [{ content: { parts: [{ text: "a\nb" }, { text: "\nc" }] } }] } } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    };
  };
  fn.calls = calls;
  return fn;
}

test("INV-US2-04: 要求は generateContent への POST で、指示文と、受け取った URL そのままの file_uri を送る", async () => {
  const fetch = fakeFetch();
  await summarize(VIDEO, { apiKey: KEY, language: "en", timeoutMs: 1000, fetch });
  const [{ url, init, body }] = fetch.calls;
  assert.strictEqual(url, `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`);
  assert.strictEqual(init.method, "POST");
  assert.strictEqual(init.headers["content-type"], "application/json");
  const parts = body.contents[0].parts;
  assert.ok(parts[0].text.includes("in English"), "出力言語の指示文");
  assert.deepStrictEqual(parts[1], { file_data: { file_uri: VIDEO } });
});

test("INV-US2-04: 成功時は、候補の各部分のテキストを連結して返す", async () => {
  assert.strictEqual(await summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: fakeFetch() }), "a\nb\nc");
});

test("INV-US2-05: API キーは x-goog-api-key ヘッダにだけ載り、URL・本文に含まれない", async () => {
  const fetch = fakeFetch();
  await summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch });
  const [{ url, init }] = fetch.calls;
  assert.strictEqual(init.headers["x-goog-api-key"], KEY);
  assert.ok(!url.includes(KEY));
  assert.ok(!init.body.includes(KEY));
});

test("INV-US2-06: timeoutMs を過ぎた要求は中断され、TIMEOUT を投げる", async () => {
  let aborted = false;
  const fetch = (_url, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => {
        aborted = true;
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      });
    });
  await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 20, fetch }), { code: "TIMEOUT" });
  assert.ok(aborted, "要求そのものを中断する（裏で動き続けない）");
});

test("INV-US2-07: 失敗時のエラーの文に、API キーが含まれない（本文がキーを含む場合も）", async () => {
  for (const [status, body] of [[400, `API key ${KEY} not valid`], [500, `internal ${KEY}`], [429, "quota"]]) {
    await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: fakeFetch({ status, body }) }), (e) => {
      assert.ok(!e.message.includes(KEY), e.message);
      return true;
    });
  }
  const throwing = async () => {
    throw new TypeError(`Failed to fetch ${KEY}`);
  };
  await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: throwing }), (e) => !e.message.includes(KEY) && e.code === "NETWORK");
});

test("INV-US2-07: HTTP の失敗は api-error の分類のコードで投げる", async () => {
  await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: fakeFetch({ status: 429, body: "x" }) }), { code: "QUOTA" });
});

test("INV-US2-08: 候補もテキストも無い 200 の応答は VIDEO_UNSUPPORTED", async () => {
  for (const body of [{}, { candidates: [] }, { candidates: [{ content: { parts: [{ text: "  " }] } }] }, { promptFeedback: { blockReason: "SAFETY" } }]) {
    await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: fakeFetch({ body }) }), { code: "VIDEO_UNSUPPORTED" }, JSON.stringify(body));
  }
});

test("INV-US2-08: testKey は動画を含まない短い要求を、同じモデル・同じキーの渡し方で送る", async () => {
  const fetch = fakeFetch({ body: { candidates: [{ content: { parts: [{ text: "OK" }] } }] } });
  await testKey(KEY, { fetch });
  const [{ url, init, body }] = fetch.calls;
  assert.ok(url.includes(`/models/${MODEL}:generateContent`));
  assert.strictEqual(init.headers["x-goog-api-key"], KEY);
  assert.deepStrictEqual(body.contents[0].parts, [{ text: "Reply with OK." }]);
});

test("INV-US2-08: testKey は失敗を分類して投げる（無効なキー）", async () => {
  await assert.rejects(testKey(KEY, { fetch: fakeFetch({ status: 401, body: "" }) }), { code: "INVALID_KEY" });
});

test("INV-US2-07: 混雑の 503 は、testKey・summarize のどちらも UNAVAILABLE で投げる", async () => {
  const busy = () => fakeFetch({ status: 503, body: '{"error":{"code":503,"status":"UNAVAILABLE"}}' });
  await assert.rejects(testKey(KEY, { fetch: busy() }), { code: "UNAVAILABLE" });
  await assert.rejects(summarize(VIDEO, { apiKey: KEY, language: "ja", timeoutMs: 1000, fetch: busy() }), { code: "UNAVAILABLE" });
});
