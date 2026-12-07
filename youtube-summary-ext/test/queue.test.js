// T203: createQueue の不変条件（INV-ST2-05〜08）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { createQueue } from "../src/background/queue.js";

/** 外から完了させられる処理を作る。 */
function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}
/** 待ち時間に頼らず、すでに解決済みの Promise の続き（マイクロタスク）を十分な回数だけ進める。 */
const tick = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

test("INV-ST2-05: 同時に実行する処理は1つだけ（2つ目は1つ目が終わってから始まる）", async () => {
  const gates = { a: deferred(), b: deferred() };
  let active = 0;
  let maxActive = 0;
  const started = [];
  const q = createQueue({
    timeoutMs: 1000,
    run: async (id) => {
      started.push(id);
      active++;
      maxActive = Math.max(maxActive, active);
      await gates[id].promise;
      active--;
      return `result-${id}`;
    },
  });
  const pa = q.enqueue("a");
  const pb = q.enqueue("b");
  await tick();
  assert.deepStrictEqual(started, ["a"], "b はまだ始まらない");
  gates.a.resolve();
  assert.deepStrictEqual(await pa, { ok: true, value: "result-a" });
  await tick();
  assert.deepStrictEqual(started, ["a", "b"]);
  gates.b.resolve();
  assert.deepStrictEqual(await pb, { ok: true, value: "result-b" });
  assert.strictEqual(maxActive, 1);
});

test("INV-ST2-05: 順番待ちの要求には waiting、始まったら running が通知される", async () => {
  const gate = deferred();
  const q = createQueue({ timeoutMs: 1000, run: async (id) => (id === "a" ? gate.promise : "x") });
  const statusA = [];
  const statusB = [];
  const pa = q.enqueue("a", (s) => statusA.push(s));
  const pb = q.enqueue("b", (s) => statusB.push(s));
  await tick();
  assert.deepStrictEqual(statusA, ["running"], "空いていれば waiting を経由しない");
  assert.deepStrictEqual(statusB, ["waiting"]);
  gate.resolve("done");
  await pa;
  await pb;
  assert.deepStrictEqual(statusB, ["waiting", "running"]);
});

test("INV-ST2-06: 実行中・待ち行列にある動画IDと同じ要求は、新しい処理を作らず同じ結果を返す", async () => {
  const gate = deferred();
  let calls = 0;
  const q = createQueue({
    timeoutMs: 1000,
    run: async () => {
      calls++;
      return gate.promise;
    },
  });
  const statuses = [];
  const p1 = q.enqueue("a");
  const p2 = q.enqueue("a", (s) => statuses.push(s)); // 実行中の動画への重複
  const p3 = q.enqueue("b");
  const p4 = q.enqueue("b"); // 待ち行列にある動画への重複
  gate.resolve("R");
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.strictEqual(r1, r2, "同じ結果オブジェクト");
  assert.deepStrictEqual(statuses[0], "running", "重複した要求にも現在の状態が通知される");
  const [r3, r4] = await Promise.all([p3, p4]);
  assert.strictEqual(r3, r4, "待ち行列にある動画への重複も、同じ結果オブジェクト");
  assert.strictEqual(calls, 2, "a と b の2回だけ実行された");
});

test("INV-ST2-06: 終わった動画への新しい要求は、新しい処理として実行される（結果の保存は cache の役割）", async () => {
  let calls = 0;
  const q = createQueue({ timeoutMs: 1000, run: async () => ++calls });
  assert.deepStrictEqual(await q.enqueue("a"), { ok: true, value: 1 });
  assert.deepStrictEqual(await q.enqueue("a"), { ok: true, value: 2 });
});

test("INV-ST2-07: 上限を超えた処理は TIMEOUT で終え、再試行せず、後続を進める", async () => {
  let callsA = 0;
  const q = createQueue({
    timeoutMs: 30,
    run: async (id) => {
      if (id === "a") {
        callsA++;
        return new Promise(() => {}); // 永久に終わらない
      }
      return "ok-b";
    },
  });
  const pa = q.enqueue("a");
  const pb = q.enqueue("b");
  const ra = await pa;
  assert.strictEqual(ra.ok, false);
  assert.strictEqual(ra.code, "TIMEOUT");
  assert.deepStrictEqual(await pb, { ok: true, value: "ok-b" });
  assert.strictEqual(callsA, 1, "自動で再試行しない");
});

test("INV-ST2-08: 処理が例外で終わっても、エラーとして返し、後続を実行する", async () => {
  const q = createQueue({
    timeoutMs: 1000,
    run: async (id) => {
      if (id === "a") throw Object.assign(new Error("入力欄が見つかりません"), { code: "NO_EDITOR" });
      if (id === "b") throw new Error("素の例外");
      return "ok-c";
    },
  });
  const pa = q.enqueue("a");
  const pb = q.enqueue("b");
  const pc = q.enqueue("c");
  assert.deepStrictEqual(await pa, { ok: false, code: "NO_EDITOR", message: "入力欄が見つかりません" });
  const rb = await pb;
  assert.strictEqual(rb.ok, false);
  assert.strictEqual(rb.code, "ERROR");
  assert.strictEqual(rb.message, "素の例外");
  assert.deepStrictEqual(await pc, { ok: true, value: "ok-c" });
});

test("INV-ST2-08: 状態の通知先が例外を出しても、キューは止まらず、後続の処理が進む", async () => {
  const q = createQueue({ timeoutMs: 1000, run: async (id) => `ok-${id}` });
  const throwing = () => {
    throw new Error("通知先の失敗");
  };
  const pa = q.enqueue("a", throwing);
  const pb = q.enqueue("b", throwing);
  assert.deepStrictEqual(await pa, { ok: true, value: "ok-a" });
  assert.deepStrictEqual(await pb, { ok: true, value: "ok-b" });
});

test("INV-ST2-06: 待ち行列にある重複の要求にも、waiting → running が通知される", async () => {
  const gate = deferred();
  const q = createQueue({ timeoutMs: 1000, run: async (id) => (id === "a" ? gate.promise : "x") });
  const statuses = [];
  const pa = q.enqueue("a");
  const pb = q.enqueue("b");
  const pb2 = q.enqueue("b", (s) => statuses.push(s));
  gate.resolve("done");
  await Promise.all([pa, pb, pb2]);
  assert.deepStrictEqual(statuses, ["waiting", "running"]);
});
