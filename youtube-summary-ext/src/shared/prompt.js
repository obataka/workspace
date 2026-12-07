/**
 * Gemini へ渡す指示文を組み立てる。
 * 出力形式を指示するのは、小窓が「要点3行を先に見せ、詳細は展開式」で表示するため（spec FR-015）。
 * @param {string} videoUrl 要約したい YouTube 動画の URL
 * @returns {string} 指示文
 */
export function buildPrompt(videoUrl) {
  return [
    `次のYouTube動画を日本語で要約してください: ${videoUrl}`,
    "",
    "出力は次の形式に厳密に従ってください。",
    "1. 最初に、要点を3行で書く（1行1要点、見出しや箇条書き記号は付けない）。",
    "2. 次に、区切りとして「【詳細】」だけの行を1行置く（これは必須です）。",
    "3. その後に、詳細な要約を書く。",
  ].join("\n");
}
