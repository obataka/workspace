// Gemini API の失敗を EngineError（原因の種類 code 付き）へ分類する（plan research R3。contracts C4）。
// ステータスを主に、本文の文言を従に見る。エラー本文の形がドキュメントの系統によって違い（{"error":{"code":"authentication"}} と
// {"error":{"status":"INVALID_ARGUMENT"}}）、ステータスは両方で一貫しているため。
import { EngineError } from "./engine.js";

/** 旧来の「無効なキー＝400」の本文に現れる語。 */
const KEY_PROBLEM = /API[ _]?key/i;
/** Google 側の一時的な障害として扱うステータス。501（未実装）などは再試行しても直らないため含めない。 */
const TEMPORARY_SERVER_ERRORS = new Set([500, 502, 503, 504]);

/**
 * HTTP の失敗応答を分類する。
 * @param {number} status HTTP ステータス
 * @param {string} bodyText 応答の本文（判定にだけ使い、エラーの文には含めない）
 * @returns {EngineError}
 */
export function classifyHttpError(status, bodyText) {
  const message = `Gemini API responded with HTTP ${status}`;
  if (status === 401 || (status === 400 && KEY_PROBLEM.test(bodyText))) return new EngineError("INVALID_KEY", message);
  if (status === 403) return new EngineError("KEY_DENIED", message);
  if (status === 429) return new EngineError("QUOTA", message);
  if (status === 400 || status === 404) return new EngineError("VIDEO_UNSUPPORTED", message);
  // 混雑（503 UNAVAILABLE）などの Google 側の一時的な障害。通信の問題（NETWORK）と見せず、再試行を案内する。
  if (TEMPORARY_SERVER_ERRORS.has(status)) return new EngineError("UNAVAILABLE", message);
  return new EngineError("NETWORK", message);
}

/**
 * fetch 自体の例外（応答が無い）を分類する。
 * @param {unknown} error fetch が投げた例外
 * @returns {EngineError}
 */
export function classifyFetchError(error) {
  if (error?.name === "AbortError") return new EngineError("TIMEOUT", "Gemini API request was aborted (timeout)");
  return new EngineError("NETWORK", `Gemini API request failed: ${error?.name ?? "Error"}`);
}
