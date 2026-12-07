// T103: buildPrompt / parseSummary の不変条件（INV-ST1-01〜03, 05, 06）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { buildPrompt } from "../src/shared/prompt.js";
import { parseSummary } from "../src/shared/parse-summary.js";

const URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

test("INV-ST1-06: 目印の行（【詳細】、および Gemini が崩した =詳細=）でも、上を要点・下を詳細に分ける", () => {
  // 実測: ===詳細=== は =詳細= に崩れた。崩れる前の形も受け入れる。
  const broken = parseSummary("a\nb\nc\n=詳細=\n本文");
  assert.deepStrictEqual(broken.summaryLines, ["a", "b", "c"]);
  assert.strictEqual(broken.detail, "本文");
  assert.strictEqual(parseSummary("a\n===詳細===\n本文").kind, "split");
  assert.strictEqual(parseSummary("a\n詳細な要約\n本文").kind, "raw"); // 見出しの「詳細な要約」は区切りにしない
  const r = parseSummary("要点1\n要点2\n要点3\n【詳細】\n詳細の本文");
  assert.strictEqual(r.kind, "split");
  assert.deepStrictEqual(r.summaryLines, ["要点1", "要点2", "要点3"]);
  assert.strictEqual(r.detail, "詳細の本文");
});

test("INV-ST1-01: 指示文に動画URLと『要点3行・【詳細】・詳細』の形式指示が入る", () => {
  const p = buildPrompt(URL);
  assert.ok(p.includes(URL), "動画のURLを含む");
  assert.ok(p.includes("【詳細】"), "区切りの目印の指示を含む（--- は省かれ、=== は崩れた）");
  assert.ok(p.includes("3行"), "要点3行の指示を含む");
  assert.ok(p.includes("日本語"), "日本語の指示を含む");
});

test("INV-ST1-02: --- を含む応答は、上を要点・下を詳細に分ける", () => {
  const r = parseSummary("要点1\n要点2\n要点3\n---\n詳細の本文\n続き");
  assert.strictEqual(r.kind, "split");
  assert.deepStrictEqual(r.summaryLines, ["要点1", "要点2", "要点3"]);
  assert.strictEqual(r.detail, "詳細の本文\n続き");
});

test("INV-ST1-02: 区切り行の前後の空行は無視して分ける", () => {
  const r = parseSummary("\n要点A\n\n---\n\n詳細B\n");
  assert.strictEqual(r.kind, "split");
  assert.deepStrictEqual(r.summaryLines, ["要点A"]);
  assert.strictEqual(r.detail, "詳細B");
});

test("INV-ST1-03: --- の無い応答は全体をそのまま返す", () => {
  const text = "ただの文章\n二行目";
  const r = parseSummary(text);
  assert.strictEqual(r.kind, "raw");
  assert.strictEqual(r.text, text);
});

test("INV-ST1-03: 要点が3行でなくても欠落させない（切り詰めない）", () => {
  const r = parseSummary("a\nb\nc\nd\ne\n---\n詳細");
  assert.deepStrictEqual(r.summaryLines, ["a", "b", "c", "d", "e"]);
});

test("INV-ST1-03: 区切りが複数あっても、2つ目以降は詳細の一部として残す", () => {
  const r = parseSummary("a\n---\n詳細1\n---\n詳細2");
  assert.strictEqual(r.detail, "詳細1\n---\n詳細2");
});

test("INV-ST1-03: 行の途中の --- や、---- は区切りと見なさない", () => {
  const text = "a --- b\n----\nc";
  assert.strictEqual(parseSummary(text).kind, "raw");
});

test("INV-ST1-03: 区切りの上が空（要点が無い）なら全体をそのまま返す", () => {
  const text = "---\n詳細だけ";
  assert.strictEqual(parseSummary(text).kind, "raw");
});

test("INV-ST1-05: 【詳細】があれば、それより前の --- では分けない（先頭に見出しと水平線があっても要点が取れる）", () => {
  const r = parseSummary("要約\n---\n要点1\n要点2\n要点3\n【詳細】\n本文");
  assert.deepStrictEqual(r.summaryLines, ["要約", "要点1", "要点2", "要点3"]); // 区切りの行（---）は要点に入れない
  assert.strictEqual(r.detail, "本文");
});

test("INV-ST1-05: 崩れた =詳細= は、それより前の --- より優先する", () => {
  const r = parseSummary("見出し" + String.fromCharCode(10) + ["---", "a", "=詳細=", "本文"].join(String.fromCharCode(10)));
  assert.deepStrictEqual(r.summaryLines, ["見出し", "a"]);
  assert.strictEqual(r.detail, "本文");
});
