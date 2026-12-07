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
 * - parse-summary.js: 日本語の要約の見出し（【詳細】等）を読み取る正規表現。画面に出る文言ではなく、prompt.js の指示と対の形式
 * - gemini-tab.js・gemini-driver.js: 個人版の旧エンジン。ストーリー2（T017）で削除する
 */
const EXCLUDED_FILES = ["src/shared/prompt.js", "src/shared/parse-summary.js", "src/background/engines/gemini-tab.js", "src/content/gemini-driver.js"];

/** ひらがな・カタカナ・漢字。 */
const JAPANESE = /[\u{3040}-\u{30ff}\u{3400}-\u{9fff}]/u;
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

/** この文字の直後なら、/ は正規表現リテラルの始まり（割り算ではない）。 */
const REGEX_PREFIX = /[(,=:[!&|?{};+\-*%<>~^]/;

/**
 * JS のソースを走査し、日本語を含む文字列リテラル・テンプレート・正規表現リテラルを取り出す。
 * コメントと、console.* の呼び出しの括弧の内側（開発者向けのログ）は除く。
 * @param {string} source JS のソース
 * @returns {string[]} 見つかったリテラル
 */
function japaneseLiteralsInJs(source) {
  const found = [];
  let prev = ""; // 直前の、空白とコメントを除いた文字
  let consoleDepth = null; // console 呼び出しの内側にいるとき、その括弧の深さ（外側は null）
  let depth = 0;
  let pendingConsole = false;
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === "/" && source[i + 1] === "/") { i = source.indexOf("\n", i); if (i < 0) break; continue; }
    if (ch === "/" && source[i + 1] === "*") { const end = source.indexOf("*/", i + 2); i = end < 0 ? source.length : end + 2; continue; }
    const isRegex = ch === "/" && (prev === "" || REGEX_PREFIX.test(prev) || /(?:return|typeof)$/.test(source.slice(Math.max(0, i - 8), i).trimEnd()));
    if (ch === '"' || ch === "'" || ch === "`" || isRegex) {
      let j = i + 1;
      let inClass = false;
      while (j < source.length) {
        if (source[j] === "\\") { j += 2; continue; }
        if (isRegex) { if (source[j] === "[") inClass = true; else if (source[j] === "]") inClass = false; else if (source[j] === "/" && !inClass) break; }
        else if (source[j] === ch) break;
        j++;
      }
      const token = source.slice(i, j + 1);
      if (JAPANESE.test(token) && consoleDepth === null) found.push(token);
      i = j + 1;
      prev = ch === "/" ? ")" : ch;
      continue;
    }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "(") {
      depth++;
      if (pendingConsole) { consoleDepth = depth; pendingConsole = false; }
    } else if (ch === ")") {
      if (consoleDepth === depth) consoleDepth = null;
      depth--;
    } else if (/[\w$.]/.test(ch)) {
      const word = /^console\.\w+(?=\s*\()/.exec(source.slice(i));
      if (word && !/[\w$.]/.test(prev)) { pendingConsole = true; i += word[0].length; prev = "x"; continue; }
    }
    pendingConsole = false;
    prev = ch;
    i++;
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
    'console.warn(e); show("同じ行の後続");',
    "const re = /^【詳細】$/;",
    "const q = /\"x/; show('引用符の後');",
  ].join("\n");
  assert.deepStrictEqual(japaneseLiteralsInJs(source), ['"画面の日本語"', "`テンプレートの日本語 ${a}`", '"同じ行の後続"', "/^【詳細】$/", "'引用符の後'"]);
  assert.deepStrictEqual(japaneseTextInHtml('<!-- 注記 --><p title="題">本文</p>'), ['p title="題"', "本文"]);
});

test("INV-US1-03: 除外ファイルのうち prompt.js は実在する（改名で除外が黙って空振りしないように）", () => {
  assert.ok(listFiles("src").includes("src/shared/prompt.js"));
});
