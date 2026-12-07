// YouTube のページで動くコンテンツスクリプト（クラシックスクリプト）。
// 1. 右クリックの座標を記録する（contextMenus のクリックイベントには座標が無いため。spec FR-004）。
// 2. service worker からの小窓の更新を、overlay.js（同じ content_scripts の中。globalThis.__ytSummary に公開）へ渡す。
(() => {
  if (window.__ytSummaryContent) return; // 二重注入の防止
  window.__ytSummaryContent = true;

  let lastClick = { x: 24, y: 24 };
  // 捕捉フェーズで取る（YouTube 側が伝播を止めても記録できるように）。Shift＋右クリックも contextmenu で来る。
  document.addEventListener(
    "contextmenu",
    (event) => {
      lastClick = { x: event.clientX, y: event.clientY };
    },
    true,
  );

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "overlay-update") return false;
    try {
      globalThis.__ytSummary.handleUpdate(message, lastClick);
      sendResponse({ ok: true }); // service worker は、この応答で「小窓に反映できた」ことを知る
    } catch (e) {
      console.error("[yt-summary] 小窓の更新に失敗", e);
      sendResponse({ ok: false });
    }
    return false;
  });
})();
