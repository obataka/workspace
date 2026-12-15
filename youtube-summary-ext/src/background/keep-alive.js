// 要約中だけ、service worker の停止に備えて拡張機能 API を定期的に呼ぶ（plan research R5）。
// 個人版では停止は実測で起きなかったが、応答に最大 120 秒かかる fetch の間に止まると結果の出し先を失うため残す（plan/DECISIONS.md ST2）。
// 待機中の fetch だけで延命されるかは確かめていない。

/** 既定の間隔。service worker は約 30 秒の無操作で止まりうるため、それより短くする。 */
const DEFAULT_INTERVAL_MS = 25000;

/**
 * fn を実行する間だけ、ping を定期的に呼ぶ。成功・失敗のどちらで終わっても止める。
 * @template T
 * @param {() => Promise<T>} fn 実行する処理
 * @param {{intervalMs?: number, ping?: () => unknown}} [options] 間隔と、呼ぶ処理（既定は chrome.runtime.getPlatformInfo）
 * @returns {Promise<T>} fn の結果
 */
export async function withKeepAlive(fn, { intervalMs = DEFAULT_INTERVAL_MS, ping = () => chrome.runtime.getPlatformInfo() } = {}) {
  const timer = setInterval(() => {
    try {
      Promise.resolve(ping()).catch(() => {});
    } catch {
      // 延命の失敗で要約を止めない
    }
  }, intervalMs);
  try {
    return await fn();
  } finally {
    clearInterval(timer);
  }
}
