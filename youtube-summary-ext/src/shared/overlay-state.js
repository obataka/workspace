// クラシックスクリプト（manifest の content_scripts に直接並べる。ES モジュールを動的 import すると、
// Chrome が「Unsafe attempt to load URL」のエラーを拡張機能のエラー欄へ記録し続けたため。plan/DECISIONS.md の ST3 の後の変更）。
// 関数は globalThis.__ytSummary に公開する。テストは node:vm で読み込む（test-support/load-classic.js）。
(() => {
  /**
   * @typedef {"idle" | "waiting" | "running" | "done" | "error"} Phase
   * @typedef {{open: boolean, requestId: string | null, phase: Phase, result: any, message: string | null, code: string | null, action: "open-options" | null}} OverlayState
   */

  /**
   * 小窓の初期状態（閉じている）。
   * @returns {OverlayState}
   */
  function initialState() {
    return { open: false, requestId: null, phase: "idle", result: null, message: null, code: null, action: null };
  }

  /**
   * 小窓の状態遷移（spec FR-005・007）。画面（DOM）に触れない純粋関数。
   * - 閉じるのは "close"（×ボタン）だけ。"outsideClick" と "escape" は状態を変えない。
   * - open 以外のイベントは、開いていて、requestId が現在の要求と同じときだけ反映する
   *   （閉じた後の完了通知や、古い要求の通知で、再び開いたり表示が入れ替わったりしない）。
   * @param {OverlayState} state 現在の状態
   * @param {{type: string, requestId?: string, phase?: Phase, result?: any, message?: string, code?: string, action?: string}} event イベント
   * @returns {OverlayState} 次の状態
   */
  function reduce(state, event) {
    if (event.type === "open") {
      return { ...initialState(), open: true, requestId: event.requestId, phase: event.phase };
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
        // code は失敗の種類、action は小窓に出すボタン（"open-options" なら「設定を開く」。contracts C4）。
        return { ...state, phase: "error", message: event.message, code: event.code ?? null, action: event.action ?? null };
      default:
        return state; // outsideClick, escape など
    }
  }

  globalThis.__ytSummary = Object.assign(globalThis.__ytSummary ?? {}, { initialState, reduce });
})();
