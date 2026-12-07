// INV-US1-03: 画面に出る文言をコードに直書きしない（すべて _locales の辞書から引く）ことを固定する。
// 日本語の文字が文字列リテラルに残っていれば、英語の表示言語でも日本語が出る（spec FR-002・SC-003）。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * 検査の対象外（理由つき）。除外はここ1か所に置く。
 * - prompt.js: 日本語の要約を頼む指示文は、画面に出ない意図した日本語
 * - gemini-tab.js・gemini-driver.js: 個人版の旧エンジン。ストーリー2（T017）で削除する
 */
const EXCLUDED_FILES = ["src/shared/prompt.js", "src/background/engines/gemini-tab.js", "src/content/gemini-driver.js"];

/** ひらがな・カタカナ・漢字。 */
const JAPANESE = /[\u{3040}-\u{30ff}\u{3400}-\u{9fff}]/u;
/** コメントと文字列リテラルを、出現順に1つずつ拾う。 */
const TOKENS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;

/**
 * ディレクトリ配下のファイルを再帰的に列挙する。
 * @param {string} dir プロジェクトルートからの相対パス
 * @returns {string[]} プロジェクトルートからの相対パス（区切りは /）
 */
function listFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * JS のソースから、日本語を含む文字列リテラルを取り出す。コメントと、console.* の呼び出しと同じ行の文字列（開発者向けのログ）は除く。
 * @param {string} source JS のソース
 * @returns {string[]} 見つかった文字列リテラル
 */
function japaneseLiteralsInJs(source) {
  const found = [];
  for (const match of source.matchAll(TOKENS)) {
    const token = match[0];
    if (token.startsWith("//") || token.startsWith("/*") || !JAPANESE.test(token)) continue;
    const lineStart = source.lastIndexOf("\n", match.index) + 1;
    if (/console\.\w+\(/.test(source.slice(lineStart, match.index))) continue;
    found.push(token);
  }
  return found;
}

/**
 * HTML から、コメントを除いたテキストと属性値に含まれる日本語の断片を取り出す。
 * @param {string} source HTML のソース
 * @returns {string[]} 日本語を含む断片
 */
function japaneseTextInHtml(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/[<>]/)
    .filter((part) => JAPANESE.test(part));
}

test("INV-US1-03: src/ の JS・HTML の文字列とテキストに、日本語が含まれない（コメント・console・除外ファイルを除く）", () => {
  const offenders = listFiles("src")
    .filter((path) => /\.(js|html)$/.test(path) && !EXCLUDED_FILES.includes(path))
    .flatMap((path) => {
      const source = readFileSync(join(root, path), "utf8");
      const hits = path.endsWith(".html") ? japaneseTextInHtml(source) : japaneseLiteralsInJs(source);
      return hits.map((hit) => `${path}: ${hit}`);
    });
  assert.deepStrictEqual(offenders, []);
});

test("INV-US1-03: 検査が、文字列の日本語を拾い、コメントと console の行は拾わない（検査が空振りしていないことの確認）", () => {
  const source = [
    "// コメントの日本語",
    "/* ブロックの日本語 */",
    'const a = "画面の日本語";',
    "console.warn('ログの日本語');",
    'const url = "https://example.com"; // 後ろのコメント',
    "const b = `テンプレートの日本語 ${a}`;",
  ].join("\n");
  assert.deepStrictEqual(japaneseLiteralsInJs(source), ['"画面の日本語"', "`テンプレートの日本語 ${a}`"]);
  assert.deepStrictEqual(japaneseTextInHtml('<!-- 注記 --><p title="題">本文</p>'), ['p title="題"', "本文"]);
});

test("INV-US1-03: 除外ファイルのうち prompt.js は実在する（改名で除外が黙って空振りしないように）", () => {
  assert.ok(listFiles("src").includes("src/shared/prompt.js"));
});
