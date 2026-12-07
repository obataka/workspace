const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * YouTube の URL から動画IDを取り出す。動画ではない URL は null。
 * 対象は watch?v=、youtu.be/、shorts/（spec FR-001・009）。
 * @param {string} url 一覧のリンクや再生ページの URL
 * @returns {string | null} 11文字の動画ID。動画ではなければ null
 */
export function videoIdFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(?:www|m)\./, "");
  let candidate = null;
  if (host === "youtu.be") {
    candidate = parsed.pathname.split("/")[1];
  } else if (host === "youtube.com") {
    if (parsed.pathname === "/watch") candidate = parsed.searchParams.get("v");
    else candidate = /^\/shorts\/([^/]+)/.exec(parsed.pathname)?.[1];
  }
  return candidate && ID_PATTERN.test(candidate) ? candidate : null;
}
