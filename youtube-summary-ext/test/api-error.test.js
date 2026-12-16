// INV-US2-03: Gemini API の失敗を、利用者に示す原因の種類（コード）へ分類する規則を固定する（research R3）。
import { test } from "node:test";
import assert from "node:assert";
import { classifyHttpError, classifyFetchError } from "../src/background/engines/api-error.js";

test("INV-US2-03: 401 と、本文が API キーに触れる 400 は INVALID_KEY", () => {
  assert.strictEqual(classifyHttpError(401, "").code, "INVALID_KEY");
  assert.strictEqual(classifyHttpError(400, '{"error":{"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}').code, "INVALID_KEY");
  assert.strictEqual(classifyHttpError(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}').code, "INVALID_KEY");
});

test("INV-US2-03: 403 は KEY_DENIED、429 は QUOTA", () => {
  assert.strictEqual(classifyHttpError(403, "PERMISSION_DENIED").code, "KEY_DENIED");
  assert.strictEqual(classifyHttpError(429, "RESOURCE_EXHAUSTED").code, "QUOTA");
});

test("INV-US2-03: キーに触れないその他の 400 と 404 は VIDEO_UNSUPPORTED", () => {
  assert.strictEqual(classifyHttpError(400, '{"error":{"message":"Invalid video"}}').code, "VIDEO_UNSUPPORTED");
  assert.strictEqual(classifyHttpError(404, "").code, "VIDEO_UNSUPPORTED");
});

test("INV-US2-03: 500・502・503・504（モデルの混雑など Google 側の一時的な障害）は UNAVAILABLE", () => {
  // 実測: 混雑時の gemini-4-hydrogen は 503 {"status":"UNAVAILABLE"} を返した。通信の問題と見せないため NETWORK と分ける。
  for (const status of [500, 502, 503, 504]) assert.strictEqual(classifyHttpError(status, "").code, "UNAVAILABLE", String(status));
});

test("INV-US2-03: それ以外の想定外のステータス（501・505 などの 5xx を含む）は NETWORK", () => {
  for (const status of [418, 499, 501, 505]) assert.strictEqual(classifyHttpError(status, "").code, "NETWORK", String(status));
});

test("INV-US2-03: fetch の例外（オフライン等）は NETWORK、中断は TIMEOUT", () => {
  assert.strictEqual(classifyFetchError(new TypeError("Failed to fetch")).code, "NETWORK");
  assert.strictEqual(classifyFetchError(Object.assign(new Error("aborted"), { name: "AbortError" })).code, "TIMEOUT");
});

test("INV-US2-03: 分類の結果は EngineError で、メッセージに本文を含めない（キーが混ざりうるため）", () => {
  const error = classifyHttpError(400, "API key AIzaSECRET is invalid");
  assert.strictEqual(error.name, "EngineError");
  assert.ok(!error.message.includes("AIzaSECRET"));
  assert.ok(error.message.includes("400"));
});
