/**
 * @typedef {{kind: "split", summaryLines: string[], detail: string}
 *   | {kind: "raw", text: string}} ParsedSummary
 */

/**
 * Gemini の応答を、要点（上）と詳細（下）に分ける。
 * 分けられない応答は、情報を欠落させないよう全体をそのまま返す（spec FR-015）。
 * 区切りは「【詳細】」「---」「=詳細=」だけの行。複数の種類があるときは【詳細】を優先し、同じ種類では最初の1つで分ける。2つ目以降は詳細の一部として残す。
 * 実測（plan/U-notes.md T107）: 「---」は Gemini に省かれ、「===詳細===」は「=詳細=」に崩れた。
 * 記号を含まない「【詳細】」を主にし、崩れた形も受け入れる。
 * @param {string} text 応答のテキスト
 * @returns {ParsedSummary} 分けた結果
 */
export function parseSummary(text) {
  const lines = text.split("\n");
  // 優先順: 指示した「【詳細】」→ 崩れた「=詳細=」→ 「---」。先頭に見出しと水平線（---）が付く応答でも、要点を取り違えない。
  const dividerPatterns = [/^【詳細】$/, /^=+詳細=+$/, /^---$/];
  let dividerIndex = -1;
  for (const pattern of dividerPatterns) {
    dividerIndex = lines.findIndex((line) => pattern.test(line.trim()));
    if (dividerIndex !== -1) break;
  }
  if (dividerIndex === -1) return { kind: "raw", text };

  const summaryLines = lines
    .slice(0, dividerIndex)
    .map((line) => line.trim())
    // 空行と、区切りに見える行（先頭の見出しの下の水平線など）は、要点に入れない。
    .filter((line) => line !== "" && !dividerPatterns.some((pattern) => pattern.test(line)));
  // 要点が空なら、分ける意味が無い。全体を見せたほうが情報を落とさない。
  if (summaryLines.length === 0) return { kind: "raw", text };

  const detail = lines
    .slice(dividerIndex + 1)
    .join("\n")
    .trim();
  return { kind: "split", summaryLines, detail };
}
