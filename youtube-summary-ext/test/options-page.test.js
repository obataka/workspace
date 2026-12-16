// INV-US2-16: 設定ページ（options.html）の構成と、テスト結果の表示の対応を固定する（静的な検査。DOM の操作は手動確認 quickstart Q2〜Q3）。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { testResultKey } from "../src/background/error-display.js";

const html = readFileSync(new URL("../src/options/options.html", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

test("INV-US2-16: キー入力欄は既定で伏せ字（type=password）で、保存・削除・テストのボタンと出力言語の選択を持つ", () => {
  assert.match(html, /<input[^>]*id="api-key"[^>]*type="password"|<input[^>]*type="password"[^>]*id="api-key"/);
  for (const id of ["save", "clear", "test", "toggle-visibility"]) assert.match(html, new RegExp(`<button[^>]*id="${id}"`), id);
  assert.match(html, /<select[^>]*id="summary-language"/);
  assert.match(html, /<option[^>]*value="en"/);
  assert.match(html, /<option[^>]*value="ja"/);
});

test("INV-US2-16: Google AI Studio のキー作成ページへのリンクを、新しいタブで開く形で持つ", () => {
  assert.match(html, /<a[^>]*href="https:\/\/aistudio\.google\.com\/apikey"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
});

test("INV-US2-16: 3ステップの案内を持ち、文言はすべて data-i18n で引く（タグの外に直書きの文字が無い）", () => {
  for (const key of ["optionsStep1", "optionsStep2", "optionsStep3"]) assert.ok(html.includes(`data-i18n="${key}"`), key);
  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
  const strayText = body
    .split(/<[^>]*>/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
  assert.deepStrictEqual(strayText, []);
});

test("INV-US2-16: manifest の options_page が設定ページを指し、ファイルが実在する", () => {
  assert.strictEqual(manifest.options_page, "src/options/options.html");
  assert.ok(existsSync(new URL("../src/options/options.js", import.meta.url)));
});

test("INV-US2-16: テストの結果は spec FR-009 の4種と、Google 側の一時的な障害の計5種に対応づける（contracts C4）", () => {
  // 混雑（UNAVAILABLE）を「接続できません」に含めると、利用者が接続やキーを疑って時間を失うため分ける。
  assert.strictEqual(testResultKey("UNAVAILABLE"), "optionsTestUnavailable");
  for (const lang of ["en", "ja"]) {
    const dict = JSON.parse(readFileSync(new URL(`../_locales/${lang}/messages.json`, import.meta.url), "utf8"));
    assert.ok("optionsTestUnavailable" in dict, lang);
  }
  assert.strictEqual(testResultKey(null), "optionsTestOk");
  assert.strictEqual(testResultKey("INVALID_KEY"), "optionsTestInvalid");
  assert.strictEqual(testResultKey("KEY_DENIED"), "optionsTestInvalid");
  assert.strictEqual(testResultKey("QUOTA"), "optionsTestQuota");
  for (const code of ["NETWORK", "TIMEOUT", "VIDEO_UNSUPPORTED", "SOMETHING"]) assert.strictEqual(testResultKey(code), "optionsTestNetwork", code);
});
