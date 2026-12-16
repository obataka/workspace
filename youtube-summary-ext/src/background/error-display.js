// 失敗コード → 小窓に出す文言キーとボタン（action）の対応表（contracts C4）。対応はこのファイル1か所に置く。

/** @type {Record<string, {messageKey: string, action: "open-options" | null}>} */
const TABLE = {
  NO_API_KEY: { messageKey: "errorNoApiKey", action: "open-options" },
  INVALID_KEY: { messageKey: "errorInvalidKey", action: "open-options" },
  KEY_DENIED: { messageKey: "errorKeyDenied", action: "open-options" },
  QUOTA: { messageKey: "errorQuota", action: null },
  VIDEO_UNSUPPORTED: { messageKey: "errorVideoUnsupported", action: null },
  NETWORK: { messageKey: "errorNetwork", action: null },
  UNAVAILABLE: { messageKey: "errorUnavailable", action: null },
  TIMEOUT: { messageKey: "errorTimeout", action: null },
  NOT_VIDEO: { messageKey: "errorNotVideo", action: null },
};
const UNKNOWN = { messageKey: "errorUnknown", action: null };

/** 対応表にある失敗コード。 */
export const ERROR_CODES = Object.keys(TABLE);

/**
 * 設定ページの「テスト」の結果の文言キー（spec FR-009 の4種と、Google 側の一時的な障害。contracts C4）。
 * testKey は動画を送らないので VIDEO_UNSUPPORTED は想定外の応答として「通信エラー」に含める。
 * @param {string | null} code 失敗コード。成功なら null
 * @returns {string} 文言キー
 */
export function testResultKey(code) {
  if (code === null) return "optionsTestOk";
  if (code === "INVALID_KEY" || code === "KEY_DENIED") return "optionsTestInvalid";
  if (code === "QUOTA") return "optionsTestQuota";
  if (code === "UNAVAILABLE") return "optionsTestUnavailable";
  return "optionsTestNetwork";
}

/**
 * 失敗コードの表示を返す。
 * @param {string | undefined} code 失敗コード（EngineError の code など）
 * @returns {{messageKey: string, action: "open-options" | null}} 文言キーとボタン。未知のコードは errorUnknown・ボタンなし
 */
export function errorDisplay(code) {
  return Object.hasOwn(TABLE, code ?? "") ? { ...TABLE[code] } : { ...UNKNOWN };
}
