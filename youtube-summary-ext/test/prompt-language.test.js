// INV-US2-09: 要約の出力言語に応じた指示文を固定する（既定は個人版と同じ日本語の指示）。
import { test } from "node:test";
import assert from "node:assert";
import { buildPrompt } from "../src/shared/prompt.js";

const URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

test("INV-US2-09: en では英語で要約するよう指示し、区切りは「【詳細】」の行", () => {
  const p = buildPrompt(URL, "en");
  assert.ok(p.includes(URL));
  assert.ok(/in English/.test(p), "英語での要約を指示する");
  assert.ok(p.includes("【詳細】"), "区切りの目印は両言語で共通");
  assert.ok(/3 lines/.test(p), "要点3行の指示");
  assert.ok(!p.includes("日本語"), "日本語での要約を指示しない");
});

test("INV-US2-09: 既定と ja は同じ日本語の指示文（個人版と同じ）", () => {
  assert.strictEqual(buildPrompt(URL), buildPrompt(URL, "ja"));
  assert.ok(buildPrompt(URL, "ja").includes("日本語"));
});
