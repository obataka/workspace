// INV-US1-07: コンテンツスクリプトの文言取得 t() の性質を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { loadClassic } from "../test-support/load-classic.js";

/** chrome.i18n.getMessage の代わり。辞書に無いキーは、本物と同じく空文字を返す。 */
const fakeChrome = (dict) => ({
  i18n: { getMessage: (key, subs) => (key in dict ? dict[key].replace("$1", [subs].flat()[0] ?? "") : "") },
});

test("INV-US1-07: t() は辞書に在るキーの文言を返し、置換の引数を渡す", () => {
  const { t } = loadClassic(["src/content/i18n.js"], { chrome: fakeChrome({ hello: "Hello", withArg: "Failed: $1" }) });
  assert.strictEqual(t("hello"), "Hello");
  assert.strictEqual(t("withArg", ["boom"]), "Failed: boom");
});

test("INV-US1-07: t() は辞書に無いキーに、空文字ではなくキー名を返す（訳の漏れが画面で見える）", () => {
  const { t } = loadClassic(["src/content/i18n.js"], { chrome: fakeChrome({}) });
  assert.strictEqual(t("missingKey"), "missingKey");
});
