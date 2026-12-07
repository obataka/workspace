const KEY_PREFIX = "summary.";

/**
 * 動画IDごとの要約キャッシュを作る（spec FR-009）。
 * 保存先は、{get, set} を持つテスト用の代替実装に差し替えられる（本番は chrome.storage.local を包んだもの）。
 * 保存するのは成功の結果だけで、エラー・時間切れは保存しない（次の要求で再実行できるようにする）。
 * 容量の上限や古いものの削除は設けていない（個人利用で、1件は数KBと見込む。chrome.storage.local の容量の上限は確かめていない）。
 * @param {{get: (key: string) => Promise<any>, set: (key: string, value: any) => Promise<void>}} storage 保存先
 * @returns {{getOrCompute: (videoId: string, compute: () => Promise<{ok: boolean, value?: any}>) => Promise<any>}}
 */
export function createCache(storage) {
  return {
    /**
     * 保存済みならそれを返し、無ければ compute の結果を返す（成功なら保存する）。
     * @param {string} videoId 動画ID
     * @param {() => Promise<{ok: boolean, value?: any}>} compute 保存が無いときに実行する処理
     * @returns {Promise<any>} 保存済みなら cached: true を付けた成功の結果
     */
    async getOrCompute(videoId, compute) {
      const key = KEY_PREFIX + videoId;
      const hit = await storage.get(key);
      if (hit !== undefined) return { ok: true, value: hit, cached: true };
      const result = await compute();
      if (result.ok) {
        // 保存に失敗（容量超過など。非同期・同期のどちらの失敗でも）しても、計算済みの要約は捨てずに返す。
        try {
          await storage.set(key, result.value);
        } catch (e) {
          console.warn("[yt-summary] キャッシュの保存に失敗", e);
        }
      }
      return result;
    },
  };
}
