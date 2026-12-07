// service worker。右クリックメニューの登録と、要求 → キャッシュ → キュー → エンジン → 小窓 の配線を行う。
import { summarize } from "./engines/gemini-tab.js";
import { createQueue } from "./queue.js";
import { createCache } from "./cache.js";
import { parseSummary } from "../shared/parse-summary.js";
import { videoIdFromUrl } from "../shared/video-id.js";

/** 一覧などの動画リンク上のメニュー。 */
const MENU_LINK_ID = "summarize";
/** 再生ページ・動画上のメニュー（Shift＋右クリックの標準メニューへの保険。spec FR-003）。 */
const MENU_PAGE_ID = "summarize-page";
/** エンジンの応答を待つ上限（spec FR-017）。 */
const ENGINE_TIMEOUT_MS = 120000;
/** キューの1件あたりの上限。エンジン自身の時間切れ（原因を区別して返す）が先に決まるよう、エンジンの上限より10秒長くする。 */
const QUEUE_TIMEOUT_MS = ENGINE_TIMEOUT_MS + 10000;
/** 再生ページ（保険のメニューの対象。動画リンクの URL と同じ形）。 */
const PLAYER_PAGE_PATTERNS = ["https://www.youtube.com/watch*", "https://www.youtube.com/shorts/*"];
/** 一覧のサムネイル等の動画リンクに限定する（spec FR-001）。 */
const VIDEO_LINK_PATTERNS = [...PLAYER_PAGE_PATTERNS, "https://youtu.be/*"];

const queue = createQueue({
  run: async (videoId) => parseSummary(await summarize(`https://www.youtube.com/watch?v=${videoId}`, { timeoutMs: ENGINE_TIMEOUT_MS })),
  timeoutMs: QUEUE_TIMEOUT_MS,
});

const cache = createCache({
  get: async (key) => (await chrome.storage.local.get(key))[key],
  set: (key, value) => chrome.storage.local.set({ [key]: value }),
});

/** メニューを作り直す。メニューの題名は作った時点の表示言語で決まり、ブラウザの再起動後も残るため、起動のたびにも呼ぶ。 */
function rebuildMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_LINK_ID,
      title: chrome.i18n.getMessage("menuSummarize"),
      contexts: ["link"],
      targetUrlPatterns: VIDEO_LINK_PATTERNS,
      documentUrlPatterns: ["https://www.youtube.com/*"],
    });
    chrome.contextMenus.create({
      id: MENU_PAGE_ID,
      title: chrome.i18n.getMessage("menuSummarize"),
      contexts: ["page", "video"],
      documentUrlPatterns: PLAYER_PAGE_PATTERNS,
    });
  });
}

// インストール・更新・再読み込み、およびブラウザの起動のたびに、メニューを作り直す（表示言語の変更に追従する）。
chrome.runtime.onInstalled.addListener(rebuildMenus);
chrome.runtime.onStartup.addListener(rebuildMenus);

/**
 * 動画の要約を始める（右クリックメニュー・独自メニューの共通の入口）。結果は、小窓へのメッセージで返す。
 * @param {number} tabId 小窓を出すタブ
 * @param {string | undefined} url 要約する動画の URL（動画でなければエラーを小窓に出す）
 * @returns {Promise<void>}
 */
async function startSummary(tabId, url) {
  const requestId = crypto.randomUUID();
  /** @param {object} event 小窓へ送るイベント（requestId は自動で付く） */
  const send = (event) =>
    chrome.tabs
      .sendMessage(tabId, { type: "overlay-update", event: { ...event, requestId } }, { frameId: 0 })
      .then((response) => response?.ok === true) // 小窓の側が、描画まで終えたと応答したときだけ true
      .catch(() => false); // タブが閉じられた・ページが遷移した・コンテンツスクリプトが無い場合は、送り先が無い

  const videoId = videoIdFromUrl(url ?? "");
  // 小窓を開けないなら、要約を始めない（結果の出し先が無いまま Gemini のタブだけが動くのを防ぐ）。
  // 拡張機能の再読み込み前から開いていた YouTube のタブ、他サイトに埋め込まれた YouTube では、小窓の側が応答しない。
  if (!(await send({ type: "open", phase: "running" }))) {
    console.warn("[yt-summary] 小窓を開けませんでした（YouTube のページの再読み込みが必要、または埋め込みプレーヤーの可能性があります）");
    return;
  }
  if (videoId === null) {
    await send({ type: "error", message: chrome.i18n.getMessage("errorNotVideo") });
    return;
  }

  try {
    const result = await cache.getOrCompute(videoId, () =>
      queue.enqueue(videoId, (status) => send({ type: "status", phase: status })),
    );
    if (result.ok) await send({ type: "done", result: result.value });
    // 時間切れは表示言語の文に置き換える。それ以外はエンジンの文をそのまま出す（個人版の Gemini タブのエンジンは日本語の文を返す。ストーリー2でエンジンごと差し替える）。
    else await send({ type: "error", message: result.code === "TIMEOUT" ? chrome.i18n.getMessage("errorTimeout") : result.message });
  } catch (e) {
    // cache・queue から例外が出ても、小窓を「生成中…」のまま残さない（送り先のタブが無い場合を除く）。
    console.error("[yt-summary] 要約の処理に失敗", e);
    await send({ type: "error", message: chrome.i18n.getMessage("errorGeneric", String(e?.message ?? e)) });
  }
}

/**
 * startSummary を呼び、失敗はログに残す（呼び出し元は結果を待たない）。
 * @param {number} tabId 小窓を出すタブ
 * @param {string | undefined} url 要約する動画の URL
 */
function startSummaryLogged(tabId, url) {
  startSummary(tabId, url).catch((e) => console.error("[yt-summary] 要約の処理に失敗", e));
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  const url = info.menuItemId === MENU_LINK_ID ? info.linkUrl : info.menuItemId === MENU_PAGE_ID ? info.pageUrl : null;
  if (url === null) return;
  startSummaryLogged(tab.id, url);
});

// 再生中の動画の独自メニュー（content/player-menu.js）からの依頼。
chrome.runtime.onMessage.addListener((message, sender) => {
  // YouTube のトップフレームから来たメッセージだけ受ける（フレーム番号と origin で判定。同じページの別のコンテンツスクリプトは区別しない）。
  if (message?.type !== "summarize" || !sender.tab?.id || sender.frameId !== 0 || sender.origin !== "https://www.youtube.com") return false;
  startSummaryLogged(sender.tab.id, message.url);
  return false;
});
