// INV-US2-11: 失敗コードから、小窓に出す文言キーとボタン（action）への対応を固定する（contracts C4）。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { errorDisplay, ERROR_CODES } from "../src/background/error-display.js";

const readLocale = (lang) => JSON.parse(readFileSync(new URL(`../_locales/${lang}/messages.json`, import.meta.url), "utf8"));

test("INV-US2-11: action が open-options になるのは NO_API_KEY・INVALID_KEY・KEY_DENIED だけ", () => {
  const withAction = ERROR_CODES.filter((code) => errorDisplay(code).action === "open-options").sort();
  assert.deepStrictEqual(withAction, ["INVALID_KEY", "KEY_DENIED", "NO_API_KEY"]);
  for (const code of ERROR_CODES) if (!withAction.includes(code)) assert.strictEqual(errorDisplay(code).action, null, code);
});

test("INV-US2-11: contracts C4 の9種のコードを持ち、未知のコードは errorUnknown・ボタンなし", () => {
  assert.deepStrictEqual([...ERROR_CODES].sort(), ["INVALID_KEY", "KEY_DENIED", "NETWORK", "NOT_VIDEO", "NO_API_KEY", "QUOTA", "TIMEOUT", "UNAVAILABLE", "VIDEO_UNSUPPORTED"]);
  assert.deepStrictEqual(errorDisplay("SOMETHING_ELSE"), { messageKey: "errorUnknown", action: null });
  assert.deepStrictEqual(errorDisplay(undefined), { messageKey: "errorUnknown", action: null });
});

test("INV-US2-11: 対応表の文言キーは、en・ja の辞書にすべて在る", () => {
  for (const lang of ["en", "ja"]) {
    const dict = readLocale(lang);
    for (const code of [...ERROR_CODES, "UNKNOWN"]) assert.ok(errorDisplay(code).messageKey in dict, `${lang}: ${code}`);
  }
});
