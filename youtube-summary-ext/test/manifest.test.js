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

/** 個人版の旧エンジン（spec FR-017 で削除）。 */
const REMOVED_ENGINE_FILES = ["gemini-tab.js", "gemini-driver.js"];

test("INV-US2-15: src/ のどのファイルも、削除した旧エンジン（gemini-tab.js・gemini-driver.js）を参照しない", async () => {
  const { listFiles } = await import("../test-support/list-files.js");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("..", import.meta.url));
  const offenders = listFiles(root, "src")
    .filter((path) => path.endsWith(".js") && !REMOVED_ENGINE_FILES.some((name) => path.endsWith(`/${name}`)))
    .filter((path) => REMOVED_ENGINE_FILES.some((name) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").includes(name)));
  assert.deepStrictEqual(offenders, []);
});

test("INV-US2-14: host_permissions は YouTube と Gemini API の2つだけ、permissions は contextMenus・storage だけ", () => {
  assert.deepStrictEqual([...manifest.host_permissions].sort(), ["https://generativelanguage.googleapis.com/*", "https://www.youtube.com/*"]);
  assert.deepStrictEqual([...manifest.permissions].sort(), ["contextMenus", "storage"]);
});

test("INV-US2-14: manifest.json のどこにも gemini.google.com が現れない", () => {
  assert.ok(!JSON.stringify(manifest).includes("gemini.google.com"));
});

test("INV-US2-15: manifest.json は削除した旧エンジンを参照せず、旧エンジンのファイルも存在しない", () => {
  const text = JSON.stringify(manifest);
  for (const name of REMOVED_ENGINE_FILES) assert.ok(!text.includes(name), name);
  assert.ok(!existsSync(new URL("../src/background/engines/gemini-tab.js", import.meta.url)));
  assert.ok(!existsSync(new URL("../src/content/gemini-driver.js", import.meta.url)));
});

test("INV-US2-14: 公開版の版は 1.0.1", () => {
  assert.strictEqual(manifest.version, "1.0.1");
});
