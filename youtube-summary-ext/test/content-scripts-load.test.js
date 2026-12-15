// manifest の content_scripts に並べたファイルを、並べた順に読み込んで、小窓が使える状態になることを固定する。
// 動的 import をやめ、クラシックスクリプトを直接並べたため、読み込みの順序や依存の誤りが実機でしか分からなくなるのを防ぐ。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
const youtubeScripts = manifest.content_scripts.find((c) => c.matches.includes("https://www.youtube.com/*")).js;

/** 最小限の偽のブラウザ環境（読み込み時に触れるものだけ）。 */
function fakeBrowser() {
  const listeners = [];
  return {
    window: { addEventListener() {}, innerWidth: 1000, innerHeight: 700 },
    document: { addEventListener() {}, createElement: () => ({}), documentElement: {}, body: {} },
    location: { href: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", pathname: "/watch" },
    chrome: {
      runtime: { onMessage: { addListener: (fn) => listeners.push(fn) }, sendMessage: () => Promise.resolve() },
      i18n: { getMessage: () => "" },
    },
    console,
    setTimeout: () => 0,
    ResizeObserver: class {},
    MouseEvent: class {},
    listeners,
  };
}

test("YouTube 用の content_scripts は、依存の順（position → overlay-state → overlay → youtube）に並び、エラー無く読み込める", () => {
  const order = (name) => youtubeScripts.findIndex((p) => p.endsWith(name));
  assert.ok(order("position.js") >= 0 && order("position.js") < order("overlay.js"), "position.js は overlay.js より前");
  assert.ok(order("overlay-state.js") >= 0 && order("overlay-state.js") < order("overlay.js"), "overlay-state.js は overlay.js より前");
  assert.ok(order("overlay.js") < order("youtube.js"), "overlay.js は youtube.js より前（youtube.js が handleUpdate を呼ぶ）");

  const env = fakeBrowser();
  const context = vm.createContext({ ...env });
  context.globalThis = context;
  for (const path of youtubeScripts) {
    assert.doesNotThrow(() => vm.runInContext(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), context), path);
  }
  assert.strictEqual(typeof context.__ytSummary.handleUpdate, "function", "overlay.js が handleUpdate を公開している");
  assert.strictEqual(typeof context.__ytSummary.clampPosition, "function");
  assert.strictEqual(typeof context.__ytSummary.reduce, "function");
  assert.strictEqual(typeof context.__ytSummary.t, "function", "i18n.js が t を公開している");
});

test("INV-US1-06: YouTube 用の content_scripts で、i18n.js は t() を使うどのスクリプトよりも先に読み込まれる", () => {
  const i18nIndex = youtubeScripts.findIndex((p) => p.endsWith("/i18n.js"));
  assert.ok(i18nIndex >= 0, "i18n.js が content_scripts に在る");
  for (const [index, path] of youtubeScripts.entries()) {
    if (index === i18nIndex) continue;
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    if (/\bt\(/.test(source)) assert.ok(i18nIndex < index, `${path} は t() を使うので、i18n.js より後に読み込む`);
  }
});

test("YouTube 用の content_scripts は、動的 import に頼らない（web_accessible_resources が無く、import() を使わない）", () => {
  assert.strictEqual(manifest.web_accessible_resources, undefined);
  for (const path of youtubeScripts) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.ok(!/\bimport\s*\(/.test(source), `${path} は import() を使わない`);
    assert.ok(!/^\s*(import|export)\s/m.test(source), `${path} は ES モジュールの構文を使わない（クラシックスクリプト）`);
  }
});
