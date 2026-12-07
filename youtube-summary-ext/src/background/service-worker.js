// service worker。右クリックメニューの登録と、メッセージの振り分けを行う。要約1件の流れは summary-flow.js が担う。
import { createSummaryFlow } from "./summary-flow.js";
import { summarize } from "./engines/gemini-api.js";
import { withKeepAlive } from "./keep-alive.js";
import { createSettings } from "../shared/settings.js";

/** 一覧などの動画リンク上のメニュー。 */
const MENU_LINK_ID = "summarize";
/** 再生ページ・動画上のメニュー（Shift＋右クリックの標準メニューへの保険。個人版 spec FR-003）。 */
const MENU_PAGE_ID = "summarize-page";
/** 再生ページ（保険のメニューの対象。動画リンクの URL と同じ形）。 */
const PLAYER_PAGE_PATTERNS = ["https://www.youtube.com/watch*", "https://www.youtube.com/shorts/*"];
/** 一覧のサムネイル等の動画リンクに限定する（個人版 spec FR-001）。 */
const VIDEO_LINK_PATTERNS = [...PLAYER_PAGE_PATTERNS, "https://youtu.be/*"];

// API キーをコンテンツスクリプト（youtube.com 上の信頼されない文脈）から読めないようにする。
// storage.local で setAccessLevel が使えるかは実機で確かめていない（quickstart Q1 でエラー欄を見る）。使えない場合も service worker の起動を止めない。
try {
  Promise.resolve(chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })).catch((e) => console.warn("[yt-summary] could not restrict storage access", e));
} catch (e) {
  console.warn("[yt-summary] could not restrict storage access", e);
}

const settings = createSettings(
  {
    get: (key) => chrome.storage.local.get(key),
    set: (items) => chrome.storage.local.set(items),
    remove: (key) => chrome.storage.local.remove(key),
  },
  () => chrome.i18n.getUILanguage(),
);

const flow = createSummaryFlow({
  settings,
  cacheStorage: {
    get: async (key) => (await chrome.storage.local.get(key))[key],
    set: (key, value) => chrome.storage.local.set({ [key]: value }),
  },
  engine: { summarize },
  t: (key) => chrome.i18n.getMessage(key) || key,
  keepAlive: withKeepAlive,
});

/** メニューを作り直す。メニューの題名は作った時点の表示言語で決まり、ブラウザの再起動後も残るため、起動のたびにも呼ぶ。 */
function rebuildMenus() {
  const title = chrome.i18n.getMessage("menuSummarize");
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_LINK_ID,
      title,
      contexts: ["link"],
      targetUrlPatterns: VIDEO_LINK_PATTERNS,
      documentUrlPatterns: ["https://www.youtube.com/*"],
    });
    chrome.contextMenus.create({
      id: MENU_PAGE_ID,
      title,
      contexts: ["page", "video"],
      documentUrlPatterns: PLAYER_PAGE_PATTERNS,
    });
  });
}

// インストール・更新・再読み込み、およびブラウザの起動のたびに、メニューを作り直す（表示言語の変更に追従する）。
chrome.runtime.onInstalled.addListener(rebuildMenus);
chrome.runtime.onStartup.addListener(rebuildMenus);

/**
 * 動画の要約を始める（右クリックメニュー・独自メニューの共通の入口）。結果は、小窓へのメッセージで返す。失敗はログに残す（呼び出し元は結果を待たない）。
 * @param {number} tabId 小窓を出すタブ
 * @param {string | undefined} url 要約する動画の URL
 */
function startSummary(tabId, url) {
  const requestId = crypto.randomUUID();
  /** @param {object} event 小窓へ送るイベント（requestId は自動で付く） */
  const send = (event) =>
    chrome.tabs
      .sendMessage(tabId, { type: "overlay-update", event: { ...event, requestId } }, { frameId: 0 })
      .then((response) => response?.ok === true) // 小窓の側が、描画まで終えたと応答したときだけ true
      .catch(() => false); // タブが閉じられた・ページが遷移した・コンテンツスクリプトが無い場合は、送り先が無い
  flow.start(url, send).catch((e) => console.error("[yt-summary] summary failed:", e?.name ?? typeof e));
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  const url = info.menuItemId === MENU_LINK_ID ? info.linkUrl : info.menuItemId === MENU_PAGE_ID ? info.pageUrl : null;
  if (url === null) return;
  startSummary(tab.id, url);
});

// YouTube のページ（content/player-menu.js・youtube.js）からの依頼。
chrome.runtime.onMessage.addListener((message, sender) => {
  // YouTube のトップフレームから来たメッセージだけ受ける（フレーム番号と origin で判定。同じページの別のコンテンツスクリプトは区別しない）。
  if (!sender.tab?.id || sender.frameId !== 0 || sender.origin !== "https://www.youtube.com") return false;
  if (message?.type === "summarize") startSummary(sender.tab.id, message.url);
  // 小窓の「設定を開く」（spec FR-013）。コンテンツスクリプトからは openOptionsPage を呼べないため、ここで開く。
  else if (message?.type === "open-options") chrome.runtime.openOptionsPage().catch((e) => console.warn("[yt-summary] could not open the options page", e));
  return false;
});
