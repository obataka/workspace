// Gemini API（generateContent）で要約するエンジン（contracts C1・C2）。要求を組み立てて送り、応答の本文を取り出すだけを担う。
// 失敗の分類は api-error.js、要約の流れ（キーの確認・キャッシュ・キュー）は summary-flow.js が担う。
import { EngineError } from "./engine.js";
import { classifyFetchError, classifyHttpError } from "./api-error.js";
import { buildPrompt } from "../../shared/prompt.js";

/** 使うモデル（plan research R1 の代替）。gemini-4-hydrogen は混雑による 503 が続き、キーのテストも通らなかったため替えた（2026-12-16）。 */
export const MODEL = "gemini-3.5-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
/** 設定ページの「テスト」の上限（plan Technical Context）。 */
const TEST_TIMEOUT_MS = 15000;
/** fetch の既定値。globalThis から切り離して呼ぶと Illegal invocation になるため包む。 */
const defaultFetch = (...args) => globalThis.fetch(...args);

/**
 * generateContent を1回呼び、応答のテキストを返す。timeoutMs で要求そのものを中断する。
 * @param {string} apiKey 利用者の API キー（ヘッダにだけ載せる。URL はログやエラーに残りやすいため）
 * @param {object[]} parts 送る parts
 * @param {{timeoutMs: number, fetch?: typeof fetch}} options 上限と、差し替え用の fetch
 * @returns {Promise<string>} 候補の各部分のテキストを連結したもの
 * @throws {EngineError} 失敗時（code は contracts C4）
 */
async function generate(apiKey, parts, { timeoutMs, fetch = defaultFetch }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    let body;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ contents: [{ parts }] }),
        signal: controller.signal,
      });
      if (!response.ok) throw classifyHttpError(response.status, await response.text().catch(() => ""));
      body = await response.json();
    } catch (e) {
      throw e instanceof EngineError ? e : classifyFetchError(e);
    }
    const text = (body?.candidates?.[0]?.content?.parts ?? []).map((part) => part?.text ?? "").join("");
    // 安全フィルタ等で本文が返らない場合（候補が無い・テキストが空）。
    if (text.trim() === "") throw new EngineError("VIDEO_UNSUPPORTED", "Gemini API returned no text");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 動画を要約する。
 * @param {string} videoUrl 要約する動画の URL（呼び出し側が watch?v= の形に組み立て直したもの。解釈せずにそのまま送る）
 * @param {{apiKey: string, language: "en" | "ja", timeoutMs: number, fetch?: typeof fetch}} options
 * @returns {Promise<string>} 応答のテキスト（分割前）
 */
export function summarize(videoUrl, { apiKey, language, timeoutMs, fetch }) {
  return generate(apiKey, [{ text: buildPrompt(videoUrl, language) }, { file_data: { file_uri: videoUrl } }], { timeoutMs, fetch });
}

/**
 * キーが使えるかを、本番と同じモデルへの短い要求で確かめる（plan research R4）。
 * @param {string} apiKey 確かめるキー
 * @param {{timeoutMs?: number, fetch?: typeof fetch}} [options]
 * @returns {Promise<void>} 使えれば解決する
 */
export async function testKey(apiKey, { timeoutMs = TEST_TIMEOUT_MS, fetch } = {}) {
  await generate(apiKey, [{ text: "Reply with OK." }], { timeoutMs, fetch });
}
