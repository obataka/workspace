// クラシックスクリプト（manifest の content_scripts に直接並べる。ES モジュールを動的 import すると、
// Chrome が「Unsafe attempt to load URL」のエラーを拡張機能のエラー欄へ記録し続けたため。plan/DECISIONS.md の ST3 の後の変更）。
// 関数は globalThis.__ytSummary に公開する。テストは node:vm で読み込む（test-support/load-classic.js）。
(() => {
  /**
   * @typedef {"idle" | "waiting" | "running" | "done" | "error"} Phase
   * @typedef {{open: boolean, requestId: string | null, phase: Phase, result: any, message: string | null}} OverlayState
   */

  /**
   * 小窓の初期状態（閉じている）。
   * @returns {OverlayState}
   */
  function initialState() {
    return { open: false, requestId: null, phase: "idle", result: null, message: null };
  }

  /**
   * 小窓の状態遷移（spec FR-005・007）。画面（DOM）に触れない純粋関数。
   * - 閉じるのは "close"（×ボタン）だけ。"outsideClick" と "escape" は状態を変えない。
   * - open 以外のイベントは、開いていて、requestId が現在の要求と同じときだけ反映する
   *   （閉じた後の完了通知や、古い要求の通知で、再び開いたり表示が入れ替わったりしない）。
   * @param {OverlayState} state 現在の状態
   * @param {{type: string, requestId?: string, phase?: Phase, result?: any, message?: string}} event イベント
   * @returns {OverlayState} 次の状態
   */
  function reduce(state, event) {
    if (event.type === "open") {
      return { open: true, requestId: event.requestId, phase: event.phase, result: null, message: null };
    }
    if (event.type === "close") return initialState();
    const applies = state.open && event.requestId === state.requestId;
    if (!applies) return state;
    switch (event.type) {
      case "status":
        return { ...state, phase: event.phase };
      case "done":
        return { ...state, phase: "done", result: event.result };
      case "error":
        return { ...state, phase: "error", message: event.message };
      default:
        return state; // outsideClick, escape など
    }
  }

  globalThis.__ytSummary = Object.assign(globalThis.__ytSummary ?? {}, { initialState, reduce });
})();
