/**
 * Gemini へ渡す指示文を組み立てる。
 * 出力形式を指示するのは、小窓が「要点3行を先に見せ、詳細は展開式」で表示するため（個人版 spec FR-015）。
 * 区切りの行は、英語でも「【詳細】」にする（shared/parse-summary.js を言語で分けないため。plan research R7）。
 * @param {string} videoUrl 要約したい YouTube 動画の URL
 * @param {"en" | "ja"} [language] 要約の出力言語（既定は日本語。個人版と同じ指示文になる）
 * @returns {string} 指示文
 */
export function buildPrompt(videoUrl, language = "ja") {
  if (language === "en") {
    return [
      `Summarize the following YouTube video in English: ${videoUrl}`,
      "",
      "Follow this output format exactly.",
      "1. First, write the key points in 3 lines (one point per line, no headings or bullet symbols).",
      "2. Next, put a separator line that contains only 「【詳細】」 (this is required).",
      "3. Then, write a detailed summary.",
    ].join("\n");
  }
  return [
    `次のYouTube動画を日本語で要約してください: ${videoUrl}`,
    "",
    "出力は次の形式に厳密に従ってください。",
    "1. 最初に、要点を3行で書く（1行1要点、見出しや箇条書き記号は付けない）。",
    "2. 次に、区切りとして「【詳細】」だけの行を1行置く（これは必須です）。",
    "3. その後に、詳細な要約を書く。",
  ].join("\n");
}
