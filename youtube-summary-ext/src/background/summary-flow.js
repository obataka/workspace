// 要約1件の流れ（plan「主な処理の流れ」1・2）: 小窓を開く → 動画 ID の検証 → 設定（キー・出力言語）→ キャッシュ → キュー → エンジン → 小窓。
// 依存（設定・保存先・エンジン・文言・延命）を引数で受け、service worker から切り離してテストできるようにする。
import { createQueue } from "./queue.js";
import { createCache } from "./cache.js";
import { errorDisplay } from "./error-display.js";
import { parseSummary } from "../shared/parse-summary.js";
import { videoIdFromUrl } from "../shared/video-id.js";

/** エンジンの応答を待つ上限（個人版 spec FR-017）。 */
const ENGINE_TIMEOUT_MS = 120000;
/** キューの1件あたりの上限。エンジン自身の時間切れ（中断して TIMEOUT を返す）が先に決まるよう、10秒長くする。 */
const QUEUE_TIMEOUT_MS = ENGINE_TIMEOUT_MS + 10000;

/**
 * 要約の流れを作る。
 * @param {object} deps
 * @param {{getApiKey: () => Promise<string | null>, getSummaryLanguage: () => Promise<"en" | "ja">}} deps.settings 利用者設定（shared/settings.js）
 * @param {{get: (key: string) => Promise<any>, set: (key: string, value: any) => Promise<void>}} deps.cacheStorage 要約キャッシュの保存先
 * @param {{summarize: (videoUrl: string, options: object) => Promise<string>}} deps.engine エンジン（engines/gemini-api.js）
 * @param {(key: string) => string} deps.t 文言キー → 表示言語の文
 * @param {<T>(fn: () => Promise<T>) => Promise<T>} deps.keepAlive 要約中の延命（keep-alive.js の withKeepAlive）
 * @param {{warn: Function, error: Function}} [deps.log] ログの出力先
 * @returns {{start: (url: string | undefined, send: (event: object) => Promise<boolean>) => Promise<void>}}
 */
export function createSummaryFlow({ settings, cacheStorage, engine, t, keepAlive, log = console }) {
  /** キューのキー → 要求の時点の設定と URL。実行中に設定が変わっても進行中の要約には効かせない。同じキーの順番待ち中は後の要求の値が使われる。 */
  const jobs = new Map();
  const queue = createQueue({
    run: (jobKey) => {
      // 読んだらその場で消す（後から来た同キーの要求の項目を、別の要求の後始末が消さないように）。
      const { videoUrl, apiKey, language } = jobs.get(jobKey);
      jobs.delete(jobKey);
      return keepAlive(async () => parseSummary(await engine.summarize(videoUrl, { apiKey, language, timeoutMs: ENGINE_TIMEOUT_MS })));
    },
    timeoutMs: QUEUE_TIMEOUT_MS,
  });
  const cache = createCache(cacheStorage);

  /**
   * 失敗を、コード・表示言語の文・ボタンで送る（文はコードから引き、エンジンの文は出さない。API キーが混ざらないように）。
   * @param {(event: object) => Promise<boolean>} send 小窓へ送る
   * @param {string | undefined} code 失敗コード
   */
  const sendError = (send, code) => {
    const { messageKey, action } = errorDisplay(code);
    return send({ type: "error", code: code ?? null, message: t(messageKey), action });
  };

  return {
    /**
     * 1件の要約を行い、経過と結果を send で小窓へ送る。
     * @param {string | undefined} url 右クリックされた動画の URL
     * @param {(event: object) => Promise<boolean>} send 小窓へ送る（描画できたら true）
     */
    async start(url, send) {
      // 小窓を開けないなら、要約を始めない（結果の出し先が無いまま API を呼ばない）。
      if (!(await send({ type: "open", phase: "running" }))) {
        log.warn("[yt-summary] could not open the popup (reload the YouTube page, or the player is embedded)");
        return;
      }
      const videoId = videoIdFromUrl(url ?? "");
      if (videoId === null) return void (await sendError(send, "NOT_VIDEO"));
      try {
        const [apiKey, language] = await Promise.all([settings.getApiKey(), settings.getSummaryLanguage()]);
        if (!apiKey) return void (await sendError(send, "NO_API_KEY"));
        // キャッシュとキューのキーに出力言語を含める（spec FR-015）。キャッシュの保存キーは summary.<lang>.<videoId> になる。
        const jobKey = `${language}.${videoId}`;
        const result = await cache.getOrCompute(jobKey, () => {
          // URL は検証済みの ID から組み立て直す（付加パラメータを API へ送らない）。
          jobs.set(jobKey, { videoUrl: `https://www.youtube.com/watch?v=${videoId}`, apiKey, language });
          return queue.enqueue(jobKey, (status) => send({ type: "status", phase: status }));
        });
        if (result.ok) await send({ type: "done", result: result.value });
        else await sendError(send, result.code);
      } catch (e) {
        // cache・queue の例外でも、小窓を「生成中」のまま残さない。ログには種類だけを残す（文にキーが混ざる可能性を避ける）。
        log.error("[yt-summary] summary failed:", e?.name ?? typeof e);
        await sendError(send, undefined);
      }
    },
  };
}
