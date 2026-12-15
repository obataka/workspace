// INV-US1-03: 右クリックメニューの題名が、インストール時だけでなくブラウザ起動時にも表示言語の辞書から作り直されることを固定する。
import { test } from "node:test";
import assert from "node:assert";

test("INV-US1-03: onInstalled・onStartup のどちらでも、menuSummarize の題名で2つのメニューを作る", async () => {
  const listeners = {};
  const created = [];
  const event = (name) => ({ addListener: (fn) => (listeners[name] = fn) });
  const noop = { addListener() {} };
  let onMessage;
  let optionsOpened = 0;
  let accessLevel;
  globalThis.chrome = {
    i18n: { getMessage: (key) => `msg:${key}`, getUILanguage: () => "en" },
    runtime: { onInstalled: event("installed"), onStartup: event("startup"), onMessage: { addListener: (fn) => (onMessage = fn) }, openOptionsPage: async () => void optionsOpened++ },
    contextMenus: { removeAll: (cb) => cb(), create: (item) => created.push(item), onClicked: noop },
    storage: { local: { get: async () => ({}), set: async () => {}, setAccessLevel: async (o) => void (accessLevel = o) } },
  };
  await import("../src/background/service-worker.js");
  for (const name of ["installed", "startup"]) {
    assert.strictEqual(typeof listeners[name], "function", `${name} の登録が無い`);
    created.length = 0;
    listeners[name]();
    assert.deepStrictEqual(created.map((m) => m.title), ["msg:menuSummarize", "msg:menuSummarize"], name);
  }

  // API キーをコンテンツスクリプトから読ませない（R5）。
  assert.deepStrictEqual(accessLevel, { accessLevel: "TRUSTED_CONTEXTS" });

  // open-options の受け口は、YouTube のトップフレームからだけ受ける（R8）。
  const yt = "https://www.youtube.com";
  const send = (sender) => onMessage({ type: "open-options" }, sender);
  send({ tab: { id: 1 }, frameId: 0, origin: yt });
  assert.strictEqual(optionsOpened, 1, "トップフレームでは開く");
  send({ tab: { id: 1 }, frameId: 3, origin: yt });
  send({ tab: { id: 1 }, frameId: 0, origin: "https://evil.example" });
  send({ frameId: 0, origin: yt });
  assert.strictEqual(optionsOpened, 1, "子フレーム・別の origin・タブ無しでは開かない");
});
