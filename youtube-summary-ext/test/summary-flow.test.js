// INV-US2-12・13・17〜19: 要約1件の流れ（summary-flow.js）を固定する。エンジン・保存先は差し替え、実際には通信しない。
import { test } from "node:test";
import assert from "node:assert";
import { createSummaryFlow } from "../src/background/summary-flow.js";
import { EngineError } from "../src/background/engines/engine.js";

const KEY = "test-key-SECRET-123";
const ID = "dQw4w9WgXcQ";

/** 偽の部品をそろえる。engine.summarize の振る舞いは impl で差し替える。 */
function setup({ apiKey = KEY, language = "en", impl } = {}) {
  const settings = { apiKey, language, getApiKey: async () => settings.apiKey, getSummaryLanguage: async () => settings.language };
  const storage = new Map();
  const calls = [];
  const engine = {
    summarize: async (url, options) => {
      calls.push({ url, ...options });
      return impl ? impl(url, options) : "p1\np2\np3\n【詳細】\ndetail";
    },
  };
  const logs = [];
  const log = { warn: (...a) => logs.push(a), error: (...a) => logs.push(a) };
  const flow = createSummaryFlow({
    settings,
    cacheStorage: { get: async (k) => storage.get(k), set: async (k, v) => storage.set(k, v) },
    engine,
    t: (key) => `t:${key}`,
    keepAlive: (fn) => fn(),
    log,
  });
  /** 1件の要約を走らせ、小窓へ送られたイベントを返す。 */
  const run = async (url = `https://www.youtube.com/watch?v=${ID}`) => {
    const events = [];
    await flow.start(url, async (event) => (events.push(event), true));
    return events;
  };
  return { settings, storage, calls, logs, run, flow };
}

test("INV-US2-12: API キーが未設定なら、エンジンを一度も呼ばずに NO_API_KEY を「設定を開く」付きで送る", async () => {
  for (const apiKey of [null, ""]) {
    const { calls, run } = setup({ apiKey });
    const events = await run();
    assert.strictEqual(calls.length, 0);
    assert.deepStrictEqual(events.at(-1), { type: "error", code: "NO_API_KEY", message: "t:errorNoApiKey", action: "open-options" });
  }
});

test("INV-US2-12: 動画でない URL は NOT_VIDEO、小窓を開けないときは何もしない", async () => {
  const { calls, run, flow } = setup();
  const events = await run("https://www.youtube.com/@channel");
  assert.strictEqual(events.at(-1).code, "NOT_VIDEO");
  await flow.start(`https://www.youtube.com/watch?v=${ID}`, async () => false);
  assert.strictEqual(calls.length, 0);
});

test("INV-US2-13: 成功の結果は言語ごとに保存し、同じ言語は再生成せず、別の言語では別に生成する", async () => {
  const { calls, storage, settings, run } = setup();
  const first = await run();
  assert.deepStrictEqual(first.at(-1).type, "done");
  assert.deepStrictEqual(first.at(-1).result.summaryLines, ["p1", "p2", "p3"]);
  await run();
  assert.strictEqual(calls.length, 1, "同じ言語は保存結果を使う");
  settings.language = "ja";
  await run();
  assert.strictEqual(calls.length, 2, "別の言語は別に生成する");
  assert.deepStrictEqual([...storage.keys()].sort(), [`summary.en.${ID}`, `summary.ja.${ID}`]);
});

test("INV-US2-13: 失敗の結果は保存せず、次の要求で再実行する。失敗はコードと表示言語の文で送る", async () => {
  const { calls, storage, run } = setup({ impl: () => { throw new EngineError("QUOTA", "Gemini API responded with HTTP 429"); } });
  const events = await run();
  assert.deepStrictEqual(events.at(-1), { type: "error", code: "QUOTA", message: "t:errorQuota", action: null });
  await run();
  assert.strictEqual(calls.length, 2);
  assert.strictEqual(storage.size, 0);
});

test("INV-US2-17: エンジンへ渡す URL は、動画 ID から組み立て直した watch?v= の形（付加パラメータを渡さない）", async () => {
  for (const url of [`https://www.youtube.com/watch?v=${ID}&t=42s&list=PL1`, `https://youtu.be/${ID}?si=abc`, `https://www.youtube.com/shorts/${ID}`]) {
    const { calls, run } = setup();
    await run(url);
    assert.strictEqual(calls[0].url, `https://www.youtube.com/watch?v=${ID}`, url);
  }
});

test("INV-US2-18: 設定は要約1件ごとに読み、進行中の要約はそれまでのキーで終わり、次から新しいキーを使う", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  let first = true;
  const ctx = setup({ impl: async () => (first ? ((first = false), await gate, "a\n【詳細】\nb") : "c\n【詳細】\nd") });
  const running = ctx.run(`https://www.youtube.com/watch?v=${ID}`);
  await new Promise((r) => setTimeout(r, 5));
  ctx.settings.apiKey = "new-key";
  ctx.settings.language = "ja";
  release();
  await running;
  await ctx.run("https://www.youtube.com/watch?v=aaaaaaaaaaa");
  assert.deepStrictEqual(ctx.calls.map((c) => c.apiKey), [KEY, "new-key"]);
  assert.deepStrictEqual(ctx.calls.map((c) => c.language), ["en", "ja"]);
  assert.deepStrictEqual([...ctx.storage.keys()].sort(), [`summary.en.${ID}`, `summary.ja.aaaaaaaaaaa`]);
});

test("INV-US2-19: エンジンの例外の文がキーを含んでも、小窓へ送る文とログに API キーが含まれない", async () => {
  const { logs, run } = setup({ impl: () => { throw new Error(`boom ${KEY}`); } });
  const events = await run();
  assert.ok(!JSON.stringify(events).includes(KEY), JSON.stringify(events));
  assert.ok(!logs.flat().map(String).join(" ").includes(KEY));
  assert.strictEqual(events.at(-1).message, "t:errorUnknown");
});
