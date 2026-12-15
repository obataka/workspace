// YouTube のプレーヤーの独自メニュー（右クリックで出る）の末尾へ「要約」を差し込む（spec FR-002）。
// YouTube の画面構造に依存するため、壊れやすい部分をこのファイルに分けてある（plan §2）。
// 構造が想定と違っても例外を投げず、何も追加しない。保険は、Shift＋右クリックの標準メニュー（FR-003）。
// 観測（plan/U-notes.md T301）: 独自メニューは body 直下の div.ytp-contextmenu、項目は .ytp-panel-menu 配下の div.ytp-menuitem。
(() => {
  if (window.__ytSummaryPlayerMenu) return; // 二重注入の防止

  const MARKER = "data-yt-summary-item";
  /** メニューは右クリックの後に描画されるため、時間を置いて数回、差し込みを試す（二重には追加されない）。 */
  const RETRY_DELAYS_MS = [0, 100, 300];

  /**
   * 独自メニューの末尾へ「要約」の項目を1つ追加する。すでにあれば、構造が違えば、何もしない。
   * 構造が違う場合は例外を投げず false を返し、原因を警告に残す（想定どおりメニューが無いだけなら警告しない）。
   * @param {Document} doc 対象の document
   * @param {() => void} onSelect 項目が選ばれたときの処理
   * @returns {boolean} 追加したら true
   */
  function installMenuItem(doc, onSelect) {
    try {
      const list = doc.querySelector(".ytp-contextmenu .ytp-panel-menu");
      if (!list || list.querySelector(`[${MARKER}]`)) return false;

      const item = doc.createElement("div");
      item.className = "ytp-menuitem";
      item.setAttribute("role", "menuitem");
      item.setAttribute("tabindex", "0");
      item.setAttribute(MARKER, "");
      const icon = doc.createElement("div");
      icon.className = "ytp-menuitem-icon";
      const label = doc.createElement("div");
      label.className = "ytp-menuitem-label";
      label.textContent = globalThis.__ytSummary.t("menuSummarize");
      const content = doc.createElement("div");
      content.className = "ytp-menuitem-content";
      item.append(icon, label, content);
      item.addEventListener("click", onSelect);
      item.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        // Space でページがスクロールしたり、YouTube のショートカット（再生／一時停止）に届いたりしないよう止める。
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onSelect(); // 押しっぱなしでは繰り返さない
      });
      list.appendChild(item);
      return true;
    } catch (e) {
      // 構造が違う。保険の経路（標準メニュー）を壊さないよう何も追加しないが、原因は残す。
      console.warn("[yt-summary] 独自メニューへの差し込みに失敗しました（YouTube の画面構造が変わった可能性があります）", e);
      return false;
    }
  }

  /** 再生ページ（watch・shorts）か。それ以外のページ（ホームのミニプレーヤー等）では URL から動画を決められない。Shorts の実機確認はまだ。 */
  const isPlayerPage = () => /^\/(watch$|shorts\/)/.test(location.pathname);

  /** 項目が選ばれたとき: 独自メニューを閉じ、再生ページなら再生中の動画の要約を依頼する。 */
  function onSelect() {
    // 独自メニューは、メニュー外のクリックで閉じる（実機で、これで閉じることを確認した。plan/U-notes.md T303）。
    document.body?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    // 再生ページで差し込んだ項目が、ページ内遷移の後も残りうる。再生ページ以外では動画を決められないので依頼しない。
    if (!isPlayerPage()) return;
    try {
      // 拡張機能の再読み込み後の古いタブでは、同期的に例外（Extension context invalidated など）が出ることがある。メニューは先に閉じてあるので、ログだけ残す。
      chrome.runtime.sendMessage({ type: "summarize", url: location.href }).catch((e) => console.warn("[yt-summary] 要約の依頼に失敗", e));
    } catch (e) {
      console.warn("[yt-summary] 要約の依頼に失敗（拡張機能が再読み込みされた可能性があります。ページを再読み込みしてください）", e);
    }
  }

  window.__ytSummaryPlayerMenu = { installMenuItem };

  document.addEventListener(
    "contextmenu",
    (event) => {
      // 対象は、再生ページ（isPlayerPage）の .html5-video-player 内での右クリックだけ。
      if (!isPlayerPage() || !event.target?.closest?.(".html5-video-player")) return;
      RETRY_DELAYS_MS.forEach((delay) => setTimeout(() => installMenuItem(document, onSelect), delay));
    },
    true,
  );
})();
