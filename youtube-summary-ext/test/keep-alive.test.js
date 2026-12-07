// INV-US2-10: 要約中だけ service worker を延命する処理（withKeepAlive）の性質を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { withKeepAlive } from "../src/background/keep-alive.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("INV-US2-10: 処理中は定期的に呼び出し、成功で終わったら止める", async () => {
  let pings = 0;
  const result = await withKeepAlive(async () => {
    await sleep(35);
    return "done";
  }, { intervalMs: 10, ping: () => pings++ });
  assert.strictEqual(result, "done");
  assert.ok(pings >= 2, `処理中に呼ばれる（${pings} 回）`);
  const after = pings;
  await sleep(30);
  assert.strictEqual(pings, after, "終わった後は呼ばない");
});

test("INV-US2-10: 失敗で終わっても止め、例外はそのまま返す", async () => {
  let pings = 0;
  await assert.rejects(withKeepAlive(async () => {
    await sleep(15);
    throw new Error("boom");
  }, { intervalMs: 5, ping: () => pings++ }), /boom/);
  const after = pings;
  await sleep(20);
  assert.strictEqual(pings, after, "失敗の後も呼ばない");
});

test("INV-US2-10: 呼び出しが例外を出しても、処理を妨げない", async () => {
  const result = await withKeepAlive(async () => {
    await sleep(15);
    return 1;
  }, { intervalMs: 5, ping: () => { throw new Error("ping failed"); } });
  assert.strictEqual(result, 1);
});
