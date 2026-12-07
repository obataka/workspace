// 設定ページの画面（キーの保存・削除・テスト、要約の出力言語）。保存の規則は shared/settings.js、テストの要求は engines/gemini-api.js が担う。
import { createSettings } from "../shared/settings.js";
import { testKey } from "../background/engines/gemini-api.js";
import { testResultKey } from "../background/error-display.js";

const settings = createSettings(
  {
    get: (key) => chrome.storage.local.get(key),
    set: (items) => chrome.storage.local.set(items),
    remove: (key) => chrome.storage.local.remove(key),
  },
  () => chrome.i18n.getUILanguage(),
);

/**
 * 文言キーを表示言語の文にする（辞書に無ければキー名。訳の漏れを見えるようにする）。
 * @param {string} key 文言キー
 * @returns {string}
 */
const t = (key) => chrome.i18n.getMessage(key) || key;
const $ = (id) => document.getElementById(id);
const keyInput = $("api-key");
const status = $("status");

/**
 * 状態欄に文を出す。
 * @param {string} key 文言キー
 */
function showStatus(key) {
  status.textContent = t(key);
}

/** data-i18n の要素へ表示言語の文を入れる。 */
function applyI18n() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
}

/** 保存済みの設定を画面に反映する。 */
async function load() {
  keyInput.value = (await settings.getApiKey()) ?? "";
  $("summary-language").value = await settings.getSummaryLanguage();
}

$("toggle-visibility").addEventListener("click", () => {
  const hidden = keyInput.type === "password";
  keyInput.type = hidden ? "text" : "password";
  $("toggle-visibility").textContent = t(hidden ? "optionsHide" : "optionsShow");
});

$("save").addEventListener("click", async () => {
  await settings.setApiKey(keyInput.value);
  const saved = await settings.getApiKey();
  keyInput.value = saved ?? "";
  showStatus(saved ? "optionsSaved" : "optionsCleared");
});

$("clear").addEventListener("click", async () => {
  await settings.clearApiKey();
  keyInput.value = "";
  showStatus("optionsCleared");
});

$("test").addEventListener("click", async () => {
  // 要約が使うキーと同じものを試すため、先に保存してから試す（spec FR-009）。
  await settings.setApiKey(keyInput.value);
  const key = await settings.getApiKey();
  if (!key) return showStatus("errorNoApiKey");
  showStatus("optionsTesting");
  $("test").disabled = true;
  try {
    await testKey(key);
    showStatus(testResultKey(null));
  } catch (e) {
    showStatus(testResultKey(e?.code ?? "NETWORK"));
  } finally {
    $("test").disabled = false;
  }
});

$("summary-language").addEventListener("change", async (event) => {
  await settings.setSummaryLanguage(event.target.value);
  showStatus("optionsSaved");
});

applyI18n();
load().catch((e) => console.error("[yt-summary] could not load settings", e?.name ?? typeof e));
