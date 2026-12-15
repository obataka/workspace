/**
 * 利用者設定（API キー・要約の出力言語）の読み書き（data-model.md「利用者設定」）。
 * 保存先は引数で受ける（本番は chrome.storage.local。テストでは代替実装）。設定ページと service worker の両方から使う。
 * 既定値は保存せず、読むたびに UI 言語から決める（利用者が選ぶまで、ブラウザの言語の変更に追従させるため）。
 */

const API_KEY = "settings.apiKey";
const SUMMARY_LANGUAGE = "settings.summaryLanguage";
/** 要約の出力言語として選べる値。 */
export const SUMMARY_LANGUAGES = ["en", "ja"];

/**
 * 設定の読み書きを作る。
 * @param {{get: (key: string) => Promise<Record<string, any>>, set: (items: Record<string, any>) => Promise<void>, remove: (key: string) => Promise<void>}} storage 保存先
 * @param {() => string} getUILanguage ブラウザの UI 言語（chrome.i18n.getUILanguage）
 */
export function createSettings(storage, getUILanguage) {
  /**
   * 1つの値を読む。
   * @param {string} key 保存のキー
   * @returns {Promise<any>} 無ければ undefined
   */
  const read = async (key) => (await storage.get(key))[key];

  return {
    /** @returns {Promise<string | null>} 保存されたキー。未設定なら null */
    async getApiKey() {
      return (await read(API_KEY)) ?? null;
    },
    /**
     * キーを保存する。前後の空白を除き、空なら削除する。
     * @param {string} value 入力されたキー
     */
    async setApiKey(value) {
      const key = String(value ?? "").trim();
      if (key === "") await storage.remove(API_KEY);
      else await storage.set({ [API_KEY]: key });
    },
    /** キーを削除する。 */
    async clearApiKey() {
      await storage.remove(API_KEY);
    },
    /** @returns {Promise<"en" | "ja">} 保存された出力言語。未設定・想定外の値なら UI 言語から決めた既定値 */
    async getSummaryLanguage() {
      const saved = await read(SUMMARY_LANGUAGE);
      if (SUMMARY_LANGUAGES.includes(saved)) return saved;
      return String(getUILanguage() ?? "").toLowerCase().startsWith("ja") ? "ja" : "en";
    },
    /**
     * 出力言語を保存する。
     * @param {"en" | "ja"} language 出力言語
     */
    async setSummaryLanguage(language) {
      if (!SUMMARY_LANGUAGES.includes(language)) throw new Error(`unsupported summary language: ${language}`);
      await storage.set({ [SUMMARY_LANGUAGE]: language });
    },
  };
}
