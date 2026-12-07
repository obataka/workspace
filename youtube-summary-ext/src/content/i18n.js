// 表示文言の取得（クラシックスクリプト）。manifest の YouTube 用 content_scripts の先頭に置き、後のスクリプトが globalThis.__ytSummary.t を使う。
// chrome.i18n.getMessage を直接呼ばずに包むのは、辞書に無いキーで空文字になるのを避け、キー名を出して訳の漏れを画面で見えるようにするため。
(() => {
  /**
   * 現在の表示言語の文言を返す（_locales/<lang>/messages.json）。
   * @param {string} key 文言のキー
   * @param {string | string[]} [substitutions] 置換する値（$1 など）
   * @returns {string} 文言。辞書に無ければキー名
   */
  function t(key, substitutions) {
    return chrome.i18n.getMessage(key, substitutions) || key;
  }

  globalThis.__ytSummary = Object.assign(globalThis.__ytSummary ?? {}, { t });
})();
