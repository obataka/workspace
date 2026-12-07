/**
 * エンジン共通の契約:
 *   summarize(videoUrl: string, options: {timeoutMs: number}) => Promise<string>
 * 成功時は、Gemini 等が返した応答のテキスト（まだ分割していない）を返す。
 * 失敗時は EngineError を投げる。分割は shared/parse-summary.js が担う。
 */

/** エンジンの失敗。code は利用者向けの文への変換と、キャッシュしない判定に使う。 */
export class EngineError extends Error {
  /**
   * @param {string} code エラーの種類（NO_EDITOR など）
   * @param {string} message 原因の説明
   */
  constructor(code, message) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}
