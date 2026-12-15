// 小窓（Shadow DOM）。YouTube の CSS と干渉しないよう、ページ側の Shadow DOM に作る（plan §3-3）。
// 閉じるのは×ボタンだけ。外側クリックと Esc のリスナーは付けない（spec FR-007。test/overlay-state.test.js が、付けているリスナーを
// click・resize・fullscreenchange に限ることをソースの文字列で確かめ、T208 でも手動で確認した）。
// 本文は textContent だけで描画する（応答の文字列を HTML として解釈しない）。
// クラシックスクリプト。manifest で position.js・overlay-state.js の後に読み込まれる（直接並べる理由は shared/position.js の冒頭）。

(() => {
  const { clampPosition, initialState, reduce, t } = globalThis.__ytSummary;

  const WIDTH = 380;

  // .box: 見出し(.head)を固定し本文(.body)だけをスクロールさせるため、枠自体はスクロールさせず縦flexにする。
  const STYLE = `
  :host { all: initial; }
  .box {
    position: fixed; z-index: 2147483647; width: ${WIDTH}px; max-height: 60vh;
    display: flex; flex-direction: column; overflow: hidden;
    box-sizing: border-box; padding: 10px 12px 12px; border-radius: 10px;
    font: 14px/1.6 system-ui, "Hiragino Sans", "Yu Gothic UI", sans-serif;
    color: #111; background: #fff; border: 1px solid #c9c9c9; box-shadow: 0 6px 24px rgba(0,0,0,.28);
  }
  @media (prefers-color-scheme: dark) {
    .box { color: #eee; background: #272727; border-color: #555; }
  }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-weight: 600; flex: 0 0 auto; }
  .body { flex: 1 1 auto; min-height: 0; overflow: auto; }
  .close { border: 0; background: transparent; color: inherit; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px; }
  .close:hover { opacity: .6; }
  .status { opacity: .8; }
  .error { color: #c62828; white-space: pre-wrap; }
  .action { margin-top: 8px; padding: 4px 10px; border: 1px solid currentColor; border-radius: 6px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
  @media (prefers-color-scheme: dark) { .error { color: #ff8a80; } }
  ul { margin: 0 0 8px; padding-left: 1.2em; }
  details summary { cursor: pointer; opacity: .85; }
  .detail { white-space: pre-wrap; margin-top: 6px; }
  .raw { white-space: pre-wrap; }
  `;

  let state = initialState();
  let host = null;
  let boxEl = null;
  let observer = null;
  /** 最後の右クリックの座標。open のときに必ず設定される（handleUpdate）。 */
  let lastClick;

  /**
   * 子要素を作る（textContent のみ）。
   * @param {string} tag タグ名
   * @param {string} [className] クラス名
   * @param {string} [text] 本文
   * @returns {HTMLElement}
   */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** 小窓の枠（Shadow DOM）が無ければ作る。 */
  function ensureHost() {
    if (host?.isConnected) return;
    removeHost(); // ページ側に外されて作り直す場合に、古い監視を残さない
    host = document.createElement("div");
    host.id = "yt-summary-ext-overlay";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.appendChild(el("style", undefined, STYLE));
    boxEl = el("div", "box");
    shadow.appendChild(boxEl);
    attachToFullscreenRoot();
    // 「詳細を見る」の開閉などで小窓の大きさが変わっても、画面内に収め直す（spec FR-006）。画面サイズの変更は、下の resize で収め直す。
    observer = new ResizeObserver(place);
    observer.observe(boxEl);
  }

  /**
   * 小窓を、全画面の要素の配下（無ければ documentElement）へ置く。全画面の要素の外は描画されないと理解している
   * （全画面中に要約を始めた場合に、配下へ置くと表示されることは実機で確認した。plan/U-notes.md T303）。
   * 描画のたびと、全画面の入り・出（fullscreenchange）で合わせる。
   */
  function attachToFullscreenRoot() {
    const full = document.fullscreenElement;
    // video / iframe は子要素を描画しないと理解している（未確認）ので、その場合は documentElement に置く。
    const parent = full && !["VIDEO", "IFRAME"].includes(full.tagName) ? full : document.documentElement;
    if (host.parentNode !== parent) parent.appendChild(host);
  }

  /** 小窓を取り除く。 */
  function removeHost() {
    // 監視を止める（残すと、閉じた後の画面サイズ変更で place() が boxEl = null を読んで例外になる）。
    observer?.disconnect();
    observer = null;
    host?.remove();
    host = null;
    boxEl = null;
  }

  /**
   * 現在の状態に合わせて、本文の部分を描画する。
   * @returns {HTMLElement} 本文の要素
   */
  function renderBody() {
    const body = el("div", "body");
    if (state.phase === "waiting") {
      body.append(el("div", "status", t("overlayWaiting")));
    } else if (state.phase === "running") {
      body.append(el("div", "status", t("overlayRunning")));
    } else if (state.phase === "error") {
      body.append(el("div", "error", state.message ?? t("errorUnknown")));
      if (state.action === "open-options") {
        // キーが未設定・無効のとき、設定ページへ1クリックで移れるようにする（spec FR-013）。設定ページはコンテンツスクリプトから直接は開けないので、youtube.js 経由で依頼する。
        const button = el("button", "action", t("overlayOpenOptions"));
        button.type = "button";
        button.addEventListener("click", () => globalThis.__ytSummary.openOptions());
        body.append(button);
      }
    } else if (state.phase === "done" && state.result?.kind === "split") {
      const list = el("ul");
      state.result.summaryLines.forEach((line) => list.append(el("li", undefined, line)));
      body.append(list);
      if (state.result.detail) {
        const details = el("details");
        details.append(el("summary", undefined, t("overlayShowDetail")), el("div", "detail", state.result.detail));
        body.append(details);
      }
    } else if (state.phase === "done") {
      body.append(el("div", "raw", state.result?.text ?? ""));
    }
    return body;
  }

  /** 状態を画面に反映する。開いていなければ小窓を消す。 */
  function render() {
    if (!state.open) {
      removeHost();
      return;
    }
    ensureHost();
    attachToFullscreenRoot();
    const head = el("div", "head");
    const close = el("button", "close", "×");
    close.type = "button";
    close.title = t("overlayClose");
    close.addEventListener("click", () => dispatch({ type: "close" }));
    head.append(el("span", undefined, t("overlayTitle")), close);
    boxEl.replaceChildren(head, renderBody());
    place();
  }

  /** 小窓を、記録したクリック位置の付近へ、画面内に収めて置く。 */
  function place() {
    if (!boxEl) return; // 小窓が無いときの resize
    const rect = boxEl.getBoundingClientRect();
    const { left, top } = clampPosition(
      lastClick,
      { width: rect.width || WIDTH, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    );
    boxEl.style.left = `${left}px`;
    boxEl.style.top = `${top}px`;
  }

  /**
   * イベントを状態に反映して描画する。
   * @param {object} event overlay-state のイベント
   */
  function dispatch(event) {
    state = reduce(state, event);
    render();
  }

  /**
   * service worker からの更新を受けて反映する。open のときだけ、位置を最新のクリック位置にする。
   * @param {{event: object}} message overlay-update のメッセージ
   * @param {{x: number, y: number}} click 最後の右クリックの座標
   */
  function handleUpdate(message, click) {
    if (message.event.type === "open") lastClick = click;
    dispatch(message.event);
  }

  // 画面サイズが変わったときも、小窓を画面内に収め直す（縦方向の縮小は、小窓の大きさが変わらないので ResizeObserver では拾えない）。
  window.addEventListener("resize", place);

  // 全画面の入り・出で、表示中の小窓を、全画面の要素の配下へ付け替えて収め直す。付け替えないと、全画面中は見えなくなると考えられる
  // （全画面に入る前から出していた小窓での実機確認はまだ）。
  document.addEventListener("fullscreenchange", () => {
    if (!host?.isConnected) return;
    attachToFullscreenRoot();
    place();
  });

  globalThis.__ytSummary.handleUpdate = handleUpdate;
})();
