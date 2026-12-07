// gemini.google.com 上で動くコンテンツスクリプト。入力・送信・完了検出・応答の取得を行う。
// 観測の根拠は plan/U-notes.md（T104）。画面の DOM（入力欄・ボタン・応答要素）への依存は、このファイルに集める（URL への依存は gemini-tab.js にもある）。
// コンテンツスクリプトは ES モジュールとして読めないため、import を使わない単独のファイルにしている。

(() => {
  if (window.__ytSummaryGeminiDriver) return; // 二重注入の防止
  window.__ytSummaryGeminiDriver = true;

  const POLL_MS = 300;
  /** 送信直後は「回答を停止」が出るまで約0.5秒かかるため、この間は完了と判定しない（U-notes T104）。 */
  const MIN_WAIT_BEFORE_DONE_MS = 1000;
  /** 本文がこの時間変化しなければ、生成が終わったと見なす。 */
  const STABLE_MS = 2000;
  const EDITOR_WAIT_MS = 15000;

  let busy = false;

  /**
   * 指定時間だけ待つ。
   * @param {number} ms ミリ秒
   * @returns {Promise<void>}
   */
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /**
   * 失敗の結果オブジェクトを作る。code は、背景側で利用者向けの文に変換する。
   * @param {string} code エラーの種類
   * @param {string} message 原因の説明
   * @returns {{ok: false, error: {code: string, message: string}}}
   */
  const fail = (code, message) => ({ ok: false, error: { code, message } });

  /**
   * プロンプト入力欄を返す。
   * @returns {HTMLElement | null}
   */
  const findEditor = () => document.querySelector("div.ql-editor");

  /**
   * 入力欄まわりのボタンのうち、ラベルが正規表現に合うものを返す。
   * ラベルは言語で変わるため、日本語と英語の両方を受ける。
   * @param {RegExp} pattern aria-label に対するパターン
   * @returns {HTMLButtonElement | null}
   */
  const findButton = (pattern) => {
    const editor = findEditor();
    let box = editor;
    for (let i = 0; i < 6 && box && box.parentElement; i++) box = box.parentElement;
    const scope = box || document;
    return (
      [...scope.querySelectorAll("button")].find((b) => pattern.test(b.getAttribute("aria-label") || "")) || null
    );
  };

  const SEND_LABEL = /プロンプトを送信|Send message|Send prompt|Submit/i;
  const STOP_LABEL = /回答を停止|Stop response|Stop generating/i;

  /**
   * 入力欄が現れるまで待つ。
   * @param {number} timeoutMs 待つ上限
   * @returns {Promise<HTMLElement | null>} 見つからなければ null
   */
  async function waitForEditor(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const el = findEditor();
      if (el) return el;
      await sleep(POLL_MS);
    }
    return null;
  }

  /**
   * 最後の応答の本文を取り出す。
   * Gemini は区切りの「---」を水平線（hr）に描画するため innerText から消える。
   * hr は「---」の行へ戻す（spec FR-015 の区切りを保つため）。
   * @returns {string | null} 応答がまだ無ければ null
   */
  function readLastResponse() {
    const responses = document.querySelectorAll("model-response");
    const last = responses[responses.length - 1];
    const markdown = last && last.querySelector(".markdown");
    if (!markdown) return null;
    // 画面の DOM は書き換えない。複製の hr を「---」の段落に置き換え、画面外に置いて読む
    // （画面外でも描画はされるので、innerText がブロックごとの改行を保つ）。
    const clone = markdown.cloneNode(true);
    clone.querySelectorAll("hr").forEach((hr) => {
      const p = document.createElement("p");
      p.textContent = "---";
      hr.replaceWith(p);
    });
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-99999px;top:0;width:800px;";
    holder.appendChild(clone);
    document.body.appendChild(holder);
    try {
      return clone.innerText.trim();
    } finally {
      holder.remove();
    }
  }

  /**
   * 入力欄へプロンプトを入れ、送信する。
   * @param {HTMLElement} editor 入力欄
   * @param {string} prompt 指示文
   * @returns {Promise<string | null>} 失敗時はエラーの code、成功時は null
   */
  async function submitPrompt(editor, prompt) {
    editor.focus();
    // 復元された下書きが残っていても、その後ろへ追記しないよう、先に全選択して置き換える。
    document.execCommand("selectAll");
    // contenteditable は value を持たないので、入力イベントを発生させる insertText で入れる。
    document.execCommand("insertText", false, prompt);
    // 送信ボタンは、入力欄が空でなくなってから現れる。
    const deadline = Date.now() + 5000;
    let send = null;
    while (Date.now() < deadline && !(send = findButton(SEND_LABEL))) await sleep(100);
    if (!send) return "NO_SEND_BUTTON";
    send.click();
    return null;
  }

  /**
   * 応答の完了を待つ。完了の条件は、「回答を停止」ボタンが無く、応答が1件以上あり、
   * 本文が STABLE_MS の間変化しないこと（plan/U-notes.md T104）。
   * @param {number} deadlineAt 待つ上限の絶対時刻（ms）
   * @returns {Promise<{ok: true, text: string} | {ok: false, error: {code: string, message: string}}>}
   */
  async function waitForCompletion(deadlineAt) {
    const startedAt = Date.now();
    let lastText = null;
    let lastChangeAt = startedAt;
    // 「回答を停止」を一度も見ないまま完了にすると、ラベルの変更で途中の本文を返してしまう。一度見ることを完了の条件にする。
    let sawStop = false;
    // hidden を一度でも見たかを覚える。外側が先に元のタブへ戻すと、最後の1回だけでは見逃すため。
    let sawHidden = false;
    while (Date.now() < deadlineAt) {
      if (document.visibilityState === "hidden") sawHidden = true;
      await sleep(POLL_MS);
      const text = readLastResponse();
      if (text !== lastText) {
        lastText = text;
        lastChangeAt = Date.now();
      }
      const generating = findButton(STOP_LABEL) !== null;
      if (generating) sawStop = true;
      const elapsed = Date.now() - startedAt;
      if (sawStop && !generating && text && elapsed > MIN_WAIT_BEFORE_DONE_MS && Date.now() - lastChangeAt >= STABLE_MS) {
        return { ok: true, text };
      }
    }
    // 原因を区別して返す（利用者向けの文に、原因が分かる形で残す）。
    if (sawHidden) {
      return fail("TAB_HIDDEN", "Gemini のタブが裏に回り、応答が表示されませんでした（要約中は Gemini のタブを前面のままにしてください）");
    }
    if (!sawStop) {
      return fail("UI_CHANGED", "Gemini の画面の構造が変わった可能性があります（「回答を停止」のボタンを検出できませんでした）");
    }
    return fail("TIMEOUT", "Gemini の応答が時間内に完了しませんでした");
  }

  /**
   * 1件の要約依頼を実行する。
   * @param {{prompt: string, deadlineAt: number}} req 依頼
   * @returns {Promise<{ok: true, text: string} | {ok: false, error: {code: string, message: string}}>}
   */
  async function ask(req) {
    const editor = await waitForEditor(EDITOR_WAIT_MS);
    if (!editor) return fail("NO_EDITOR", "Gemini の入力欄が見つかりません（未ログイン、または画面の構造が変わった可能性があります）");
    const submitError = await submitPrompt(editor, req.prompt);
    if (submitError) return fail(submitError, "Gemini の送信ボタンが見つかりません（画面の構造が変わった可能性があります）");
    return waitForCompletion(req.deadlineAt);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "gemini-ping") {
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type !== "gemini-ask") return false;
    if (busy) {
      sendResponse(fail("BUSY", "Gemini のタブは別の要約を処理中です"));
      return false;
    }
    busy = true;
    ask(message)
      .then(sendResponse)
      .catch((e) => sendResponse(fail("DRIVER_ERROR", String(e && e.message ? e.message : e))))
      .finally(() => {
        busy = false;
      });
    return true; // 非同期に応答する
  });
})();
