/**
 * エンジン共通の契約（specs/001-store-release-byok/contracts/interfaces.md C1）:
 *   summarize(videoUrl: string, options: {apiKey: string, language: "en" | "ja", timeoutMs: number, fetch?}) => Promise<string>
 * 成功時は、Gemini API が返した応答のテキスト（まだ分割していない）を返す。
 * 失敗時は EngineError を投げる（code は contracts C4）。分割は shared/parse-summary.js が担う。
 */

/** エンジンの失敗。code は利用者向けの文への変換と、キャッシュしない判定に使う。 */
export class EngineError extends Error {
  /**
   * @param {string} code エラーの種類（contracts C4 のコード。INVALID_KEY・QUOTA など）
   * @param {string} message 原因の説明
   */
  constructor(code, message) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}
