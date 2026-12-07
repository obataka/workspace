// T204: createCache の不変条件（INV-ST2-09・10）を固定する。保存先は偽物（Map）を使う。
import { test } from "node:test";
import assert from "node:assert";
import { createCache } from "../src/background/cache.js";

/** chrome.storage.local の代わりの、メモリ上の保存先。 */
function fakeStorage() {
  const map = new Map();
  return { map, get: async (k) => map.get(k), set: async (k, v) => void map.set(k, v) };
}

test("INV-ST2-09: 保存済みの動画IDは、エンジンを呼ばずに保存済みの結果を返す", async () => {
  const cache = createCache(fakeStorage());
  let calls = 0;
  const compute = async () => (calls++, { ok: true, value: { kind: "raw", text: "要約" } });
  const first = await cache.getOrCompute("abc", compute);
  const second = await cache.getOrCompute("abc", compute);
  assert.strictEqual(calls, 1, "2回目は compute を呼ばない");
  assert.deepStrictEqual(second, { ok: true, value: { kind: "raw", text: "要約" }, cached: true });
  assert.strictEqual(first.cached, undefined);
});

test("INV-ST2-09: 動画IDごとに別々に保存する", async () => {
  const cache = createCache(fakeStorage());
  await cache.getOrCompute("a", async () => ({ ok: true, value: 1 }));
  const b = await cache.getOrCompute("b", async () => ({ ok: true, value: 2 }));
  assert.strictEqual(b.value, 2);
});

test("INV-ST2-10: エラー・時間切れの結果は保存しない（次の要求で再実行される）", async () => {
  const storage = fakeStorage();
  const cache = createCache(storage);
  let calls = 0;
  const failing = async () => (calls++, { ok: false, code: "TIMEOUT", message: "時間切れ" });
  const r = await cache.getOrCompute("abc", failing);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(storage.map.size, 0, "何も保存されない");
  await cache.getOrCompute("abc", failing);
  assert.strictEqual(calls, 2);
});

test("INV-ST2-10: 保存先の書き込みが失敗しても、計算済みの結果は返す（要約を捨てない）", async () => {
  const storage = { get: async () => undefined, set: async () => Promise.reject(new Error("quota")) };
  const cache = createCache(storage);
  const r = await cache.getOrCompute("abc", async () => ({ ok: true, value: "要約" }));
  assert.deepStrictEqual(r, { ok: true, value: "要約" });
});

test("INV-ST2-10: 保存先の set が同期で例外を投げる・Promise を返さない場合も、計算済みの結果は返す", async () => {
  const throwing = createCache({ get: async () => undefined, set: () => { throw new Error("引数の検証エラー"); } });
  assert.deepStrictEqual(await throwing.getOrCompute("a", async () => ({ ok: true, value: 1 })), { ok: true, value: 1 });
  const noPromise = createCache({ get: async () => undefined, set: () => undefined });
  assert.deepStrictEqual(await noPromise.getOrCompute("b", async () => ({ ok: true, value: 2 })), { ok: true, value: 2 });
});
