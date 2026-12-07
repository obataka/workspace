// INV-US1-03: 右クリックメニューの題名が、インストール時だけでなくブラウザ起動時にも表示言語の辞書から作り直されることを固定する。
import { test } from "node:test";
import assert from "node:assert";

test("INV-US1-03: onInstalled・onStartup のどちらでも、menuSummarize の題名で2つのメニューを作る", async () => {
  const listeners = {};
  const created = [];
  const event = (name) => ({ addListener: (fn) => (listeners[name] = fn) });
  const noop = { addListener() {} };
  globalThis.chrome = {
    i18n: { getMessage: (key) => `msg:${key}`, getUILanguage: () => "en" },
    runtime: { onInstalled: event("installed"), onStartup: event("startup"), onMessage: noop },
    contextMenus: { removeAll: (cb) => cb(), create: (item) => created.push(item), onClicked: noop },
    storage: { local: { get: async () => ({}), set: async () => {} } },
  };
  await import("../src/background/service-worker.js");
  for (const name of ["installed", "startup"]) {
    assert.strictEqual(typeof listeners[name], "function", `${name} の登録が無い`);
    created.length = 0;
    listeners[name]();
    assert.deepStrictEqual(created.map((m) => m.title), ["msg:menuSummarize", "msg:menuSummarize"], name);
  }
});
