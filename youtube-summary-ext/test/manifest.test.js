// manifest.json の公開版としての形（表示項目・アイコン）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { readPngSize } from "../test-support/png.js";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
const readLocale = (lang) => JSON.parse(readFileSync(new URL(`../_locales/${lang}/messages.json`, import.meta.url), "utf8"));
/** Chrome の manifest の description の上限（文字数）。 */
const DESCRIPTION_MAX = 132;

test("INV-US1-04: name・description は辞書の参照で、default_locale は en", () => {
  assert.strictEqual(manifest.name, "__MSG_extName__");
  assert.strictEqual(manifest.description, "__MSG_extDescription__");
  assert.strictEqual(manifest.default_locale, "en");
});

test("INV-US1-04: extDescription は en・ja とも 132 文字以内", () => {
  for (const lang of ["en", "ja"]) {
    const length = [...readLocale(lang).extDescription.message].length;
    assert.ok(length <= DESCRIPTION_MAX, `${lang}: ${length} 文字`);
  }
});

test("INV-US1-05: manifest.json の icons が 4サイズを指し、指す先のファイルが実在する", () => {
  assert.deepStrictEqual(Object.keys(manifest.icons ?? {}).map(Number).sort((a, b) => a - b), [16, 32, 48, 128]);
  for (const [size, path] of Object.entries(manifest.icons)) {
    const url = new URL(`../${path}`, import.meta.url);
    assert.ok(existsSync(url), path);
    // 掲載するサイズと、指す先の画像の実寸が一致すること（取り違えの検出）
    assert.deepStrictEqual(readPngSize(url), { width: Number(size), height: Number(size) }, path);
  }
});
