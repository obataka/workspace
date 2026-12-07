// クラシックスクリプト（manifest の content_scripts に直接並べる。ES モジュールを動的 import すると、
// Chrome が「Unsafe attempt to load URL」のエラーを拡張機能のエラー欄へ記録し続けたため。plan/DECISIONS.md の ST3 の後の変更）。
// 関数は globalThis.__ytSummary に公開する。テストは node:vm で読み込む（test-support/load-classic.js）。
(() => {
  /**
   * 小窓の左上の座標を、クリック位置の付近に置き、画面（ビューポート）の内側へ補正して返す。
   * 小窓が画面より大きい場合は、左上を余白の位置に置く（はみ出すのは右下側のみ）。
   * @param {{x: number, y: number}} click クリックの座標（ビューポート基準）
   * @param {{width: number, height: number}} size 小窓の大きさ
   * @param {{width: number, height: number}} viewport 画面の大きさ
   * @param {number} [margin] 画面の端に残す余白
   * @param {number} [offset] クリック位置からずらす量（カーソルの真下に重ねないため）
   * @returns {{left: number, top: number}} 補正後の左上の座標
   */
  function clampPosition(click, size, viewport, margin = 8, offset = 8) {
    const clamp = (value, extent, limit) => Math.max(margin, Math.min(value, limit - extent - margin));
    return {
      left: clamp(click.x + offset, size.width, viewport.width),
      top: clamp(click.y + offset, size.height, viewport.height),
    };
  }

  globalThis.__ytSummary = Object.assign(globalThis.__ytSummary ?? {}, { clampPosition });
})();
