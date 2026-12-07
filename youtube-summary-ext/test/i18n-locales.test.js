// INV-US1-01・02: 表示文言の辞書（_locales）が en と ja でそろい、コードと manifest が参照するキーがすべて辞書に在ることを固定する。
// 訳の漏れ・キーの綴り違いは、実機で表示言語を切り替えるまで気づけないため、静的に検査する。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));

/**
 * ディレクトリ配下のファイルを再帰的に列挙する。
 * @param {string} dir プロジェクトルートからの相対パス
 * @returns {string[]} プロジェクトルートからの相対パス
 */
function listFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * ソースが参照する文言キーを取り出す（t("…")・getMessage("…")・__MSG_…__・data-i18n="…"）。
 * @param {string} source ファイルの中身
 * @returns {string[]} キー
 */
function referencedKeys(source) {
  const patterns = [/\bt\(\s*["'](\w+)["']/g, /getMessage\(\s*["'](\w+)["']/g, /__MSG_(\w+)__/g, /data-i18n="(\w+)"/g];
  return patterns.flatMap((pattern) => [...source.matchAll(pattern)].map((m) => m[1]));
}

const en = readJson("_locales/en/messages.json");
const ja = readJson("_locales/ja/messages.json");

test("INV-US1-01: _locales の en と ja は、同じキー集合を持ち、どのキーも空でない文言を持つ", () => {
  assert.deepStrictEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const [lang, dict] of [["en", en], ["ja", ja]]) {
    for (const [key, entry] of Object.entries(dict)) {
      assert.ok(typeof entry.message === "string" && entry.message.trim() !== "", `${lang}.${key} の message が空`);
    }
  }
});

test("INV-US1-02: src/ と manifest.json が参照する文言キーは、すべて _locales/en に在る", () => {
  const files = ["manifest.json", ...listFiles("src").filter((p) => /\.(js|html)$/.test(p))];
  const missing = files.flatMap((path) =>
    referencedKeys(readFileSync(join(root, path), "utf8"))
      .filter((key) => !(key in en))
      .map((key) => `${path}: ${key}`),
  );
  assert.deepStrictEqual(missing, []);
});

test("INV-US1-02: 参照キーの取り出しが、4つの書き方を拾う（検査が空振りしていないことの確認）", () => {
  const sample = 't("a1") getMessage(\'a2\') "__MSG_a3__" <p data-i18n="a4"></p>';
  assert.deepStrictEqual(referencedKeys(sample), ["a1", "a2", "a3", "a4"]);
});
