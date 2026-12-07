// T205: overlay-state（小窓の状態遷移）の不変条件（INV-ST2-11・12）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { loadClassic, plain } from "../test-support/load-classic.js";

// overlay-state.js は、content_scripts に直接並べるクラシックスクリプト（動的 import を避けるため）。
const { initialState, reduce } = loadClassic(["src/shared/overlay-state.js"]);

const open = (s, requestId = "r1", phase = "running") => reduce(s, { type: "open", requestId, phase });

test("INV-ST2-11: 外側クリックと Esc では、開閉の状態を変えない（開いたまま）", () => {
  const opened = open(initialState());
  assert.strictEqual(opened.open, true);
  assert.deepStrictEqual(plain(reduce(opened, { type: "outsideClick" })), plain(opened));
  assert.deepStrictEqual(plain(reduce(opened, { type: "escape" })), plain(opened));
  const done = reduce(opened, { type: "done", requestId: "r1", result: { kind: "raw", text: "x" } });
  assert.strictEqual(reduce(done, { type: "outsideClick" }).open, true);
  assert.strictEqual(reduce(done, { type: "escape" }).open, true);
});

test("INV-ST2-11: ×ボタン（close）のイベントだけで閉じる", () => {
  const closed = reduce(open(initialState()), { type: "close" });
  assert.strictEqual(closed.open, false);
});

test("INV-ST2-12: 生成中・順番待ちから、完了・エラーへ遷移できる", () => {
  let s = open(initialState(), "r1", "waiting");
  assert.strictEqual(s.phase, "waiting");
  s = reduce(s, { type: "status", requestId: "r1", phase: "running" });
  assert.strictEqual(s.phase, "running");
  const result = { kind: "split", summaryLines: ["a", "b", "c"], detail: "d" };
  const done = reduce(s, { type: "done", requestId: "r1", result });
  assert.strictEqual(done.phase, "done");
  assert.deepStrictEqual(plain(done.result), result);
  const err = reduce(open(initialState(), "r2"), { type: "error", requestId: "r2", message: "時間切れ" });
  assert.strictEqual(err.phase, "error");
  assert.strictEqual(err.message, "時間切れ");
});

test("INV-ST2-12: 閉じた後の完了・エラー・状態の通知で、再び開かない", () => {
  const closed = reduce(open(initialState()), { type: "close" });
  for (const ev of [
    { type: "done", requestId: "r1", result: { kind: "raw", text: "x" } },
    { type: "error", requestId: "r1", message: "m" },
    { type: "status", requestId: "r1", phase: "running" },
  ]) {
    const after = reduce(closed, ev);
    assert.strictEqual(after.open, false, ev.type);
    assert.deepStrictEqual(plain(after), plain(closed), ev.type);
  }
});

test("INV-ST2-12: 古い要求（別の requestId）の通知は、新しい小窓の表示を変えない", () => {
  const second = open(open(initialState(), "r1"), "r2");
  const after = reduce(second, { type: "done", requestId: "r1", result: { kind: "raw", text: "古い" } });
  assert.deepStrictEqual(plain(after), plain(second));
});

test("INV-ST2-12: 閉じた後でも、新しい要求の open で開き直せる", () => {
  const closed = reduce(open(initialState(), "r1"), { type: "close" });
  const reopened = open(closed, "r2");
  assert.strictEqual(reopened.open, true);
  assert.strictEqual(reopened.requestId, "r2");
});

test("INV-ST2-11: overlay.js は、外側クリック・Esc を拾うリスナーを付けていない（ソースの静的な確認。イベント名を変数で渡す書き方などは検出できない）", () => {
  const source = readFileSync(new URL("../src/content/overlay.js", import.meta.url), "utf8");
  const listeners = [...source.matchAll(/addEventListener\(\s*["'](\w+)["']/g)].map((m) => m[1]);
  assert.deepStrictEqual(
    [...new Set(listeners)].sort(),
    ["click", "fullscreenchange", "resize"],
    "付けているのは×ボタンの click と、画面の変化（resize・fullscreenchange）だけ",
  );
  const documentListeners = [...source.matchAll(/document\.addEventListener\(\s*([^,)]+)/g)].map((m) => m[1].trim());
  assert.deepStrictEqual(documentListeners, ['"fullscreenchange"'], "document へのリスナーは、文字列リテラルの fullscreenchange の1つだけ（変数でイベント名を渡す書き方も拒否）");
  assert.ok(!/window\.addEventListener\(\s*["'](?!resize["'])/.test(source), "window へのリスナーは resize だけ");
});

test("INV-US2-11: error は code と action を保持し、指定が無ければ null。open で消える", () => {
  const withAction = reduce(open(initialState(), "r1"), { type: "error", requestId: "r1", code: "NO_API_KEY", message: "m", action: "open-options" });
  assert.strictEqual(withAction.code, "NO_API_KEY");
  assert.strictEqual(withAction.action, "open-options");
  const plainError = reduce(open(initialState(), "r2"), { type: "error", requestId: "r2", message: "m" });
  assert.strictEqual(plainError.code, null);
  assert.strictEqual(plainError.action, null);
  const reopened = open(withAction, "r3");
  assert.strictEqual(reopened.code, null);
  assert.strictEqual(reopened.action, null);
});

test("INV-US2-11: overlay.js は action が open-options のときだけ「設定を開く」ボタンを描き、押すと openOptions を呼ぶ（ソースの静的な確認）", () => {
  const source = readFileSync(new URL("../src/content/overlay.js", import.meta.url), "utf8");
  assert.ok(/state\.action === "open-options"/.test(source), "action で出し分ける");
  assert.ok(source.includes('t("overlayOpenOptions")'), "ボタンの文言は辞書から引く");
  assert.ok(/__ytSummary\.openOptions\(\)/.test(source), "押すと youtube.js の openOptions を呼ぶ");
});

test("INV-US2-11: youtube.js の openOptions は {type:'open-options'} を service worker へ送る", () => {
  const sent = [];
  const env = {
    window: {},
    document: { addEventListener() {} },
    chrome: { runtime: { onMessage: { addListener() {} }, sendMessage: (m) => (sent.push(m), Promise.resolve()) } },
    console,
  };
  const api = loadClassic(["src/content/youtube.js"], env);
  api.openOptions();
  assert.deepStrictEqual(plain(sent), [{ type: "open-options" }]);
});
