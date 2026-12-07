// INV-US2-01・02: 利用者設定（API キー・要約の出力言語）の保存と既定値を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { createSettings } from "../src/shared/settings.js";

/** chrome.storage.local の代わり（get はキー1つ、set はオブジェクト、remove はキー1つ）。 */
function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get: async (key) => ({ ...(key in data ? { [key]: data[key] } : {}) }),
    set: async (items) => Object.assign(data, items),
    remove: async (key) => delete data[key],
  };
}

test("INV-US2-01: API キーは前後の空白を除いて保存する", async () => {
  const storage = memoryStorage();
  const settings = createSettings(storage, () => "en-US");
  await settings.setApiKey("  key-123\n");
  assert.strictEqual(await settings.getApiKey(), "key-123");
});

test("INV-US2-01: 空白だけのキーは保存せず、削除として扱う", async () => {
  const storage = memoryStorage({ "settings.apiKey": "old" });
  const settings = createSettings(storage, () => "en-US");
  await settings.setApiKey("   ");
  assert.strictEqual(await settings.getApiKey(), null);
  assert.ok(!("settings.apiKey" in storage.data));
});

test("INV-US2-01: clearApiKey で削除でき、未設定は null", async () => {
  const storage = memoryStorage({ "settings.apiKey": "k" });
  const settings = createSettings(storage, () => "en-US");
  await settings.clearApiKey();
  assert.strictEqual(await settings.getApiKey(), null);
});

test("INV-US2-02: 出力言語が未設定なら、UI 言語が ja で始まれば ja、それ以外は en", async () => {
  for (const [ui, expected] of [["ja", "ja"], ["ja-JP", "ja"], ["en-US", "en"], ["fr", "en"], ["", "en"]]) {
    const settings = createSettings(memoryStorage(), () => ui);
    assert.strictEqual(await settings.getSummaryLanguage(), expected, ui);
  }
});

test("INV-US2-02: 保存した出力言語を返し、想定外の値は既定値として扱い、既定値は保存しない", async () => {
  const storage = memoryStorage();
  const settings = createSettings(storage, () => "ja");
  await settings.setSummaryLanguage("en");
  assert.strictEqual(await settings.getSummaryLanguage(), "en");
  storage.data["settings.summaryLanguage"] = "fr";
  assert.strictEqual(await settings.getSummaryLanguage(), "ja");
  await assert.rejects(() => settings.setSummaryLanguage("fr"));
  const fresh = memoryStorage();
  await createSettings(fresh, () => "ja").getSummaryLanguage();
  assert.deepStrictEqual(fresh.data, {});
});
