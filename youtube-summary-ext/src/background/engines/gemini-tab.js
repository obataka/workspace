import { buildPrompt } from "../../shared/prompt.js";
import { EngineError } from "./engine.js";

const GEMINI_ORIGIN = "https://gemini.google.com/";
const GEMINI_NEW_CHAT_URL = `${GEMINI_ORIGIN}app`;
const TAB_KEY = "geminiTabId";
const PAGE_READY_MS = 20000;
const KEEPALIVE_MS = 20000;
/** ドライバの判定を、全体の上限より先に返すための余裕。外側が先に決まると、原因（TAB_HIDDEN など）が利用者に届かない。 */
const DRIVER_MARGIN_MS = 5000;

/**
 * @typedef {{tabId: number | null, windowId: number | null, reminimizeWindowId: number | null}} RestoreTarget
 * 要約の前の状態へ戻す先。変更が無い項目は null。
 */

/**
 * タブの URL を返す（読み込み中は pendingUrl）。
 * @param {chrome.tabs.Tab} tab タブ
 * @returns {string} URL（無ければ空文字）
 */
const tabUrl = (tab) => tab.url || tab.pendingUrl || "";

/**
 * 指定時間だけ待つ。
 * @param {number} ms ミリ秒
 * @returns {Promise<void>}
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 以前に作った Gemini 用のタブが、まだ生きていればその ID を返す。
 * @returns {Promise<number | null>}
 */
async function findOwnedTab() {
  const stored = await chrome.storage.local.get(TAB_KEY);
  const id = stored[TAB_KEY];
  if (typeof id === "number") {
    try {
      const tab = await chrome.tabs.get(id);
      if (tabUrl(tab).startsWith(GEMINI_ORIGIN)) return id;
    } catch {
      // 利用者がタブを閉じた。下で探し直す。
    }
  }
  // 拡張機能の再読み込みで保存した ID を失っても、ピン留めの Gemini タブがあれば再利用する（タブの乱立を防ぐ）。
  const pinned = await chrome.tabs.query({ url: `${GEMINI_ORIGIN}*`, pinned: true });
  return pinned.length > 0 ? pinned[0].id : null;
}

/**
 * Gemini 用のタブを用意する。無ければ、ピン留めのバックグラウンドタブを作る（spec FR-011）。
 * 要約のたびに /app へ遷移し直して、新しいチャットにする（plan §3-2）。
 * @param {(tabId: number) => void} onCreated 新規作成した直後に呼ぶ。全体の上限で処理が打ち切られても、作ったタブを後で閉じられるようにするため
 * @returns {Promise<number>} タブ ID
 */
async function prepareTab(onCreated) {
  let tabId = await findOwnedTab();
  if (tabId === null) {
    const tab = await chrome.tabs.create({ url: GEMINI_NEW_CHAT_URL, active: false, pinned: true });
    tabId = tab.id;
    onCreated(tabId);
  } else {
    await chrome.tabs.update(tabId, { url: GEMINI_NEW_CHAT_URL });
  }
  await chrome.storage.local.set({ [TAB_KEY]: tabId });
  return tabId;
}

/**
 * Gemini のタブをアクティブにして、描画される状態にする（plan/U-notes.md T106 の決定）。
 * 非表示（hidden）のタブでは、生成が終わっても応答の要素が描画されないことを実測した（plan/U-notes.md）。
 * @param {number} tabId Gemini のタブ ID
 * @returns {Promise<RestoreTarget>} 戻す先
 */
async function activateForRendering(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const [current] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
  const previousWindow = await chrome.windows.getLastFocused();
  const geminiWindow = await chrome.windows.get(tab.windowId);
  const wasMinimized = geminiWindow.state === "minimized";
  // 戻す先は、変更を加える前に組み立てる。途中で失敗しても戻せるようにするため。
  const restore = {
    tabId: current && current.id !== tabId ? current.id : null,
    windowId: previousWindow.id !== tab.windowId ? previousWindow.id : null,
    reminimizeWindowId: wasMinimized ? tab.windowId : null,
  };
  try {
    await chrome.tabs.update(tabId, { active: true });
    // タブをアクティブにしても、ウィンドウが最小化されている・他のウィンドウの裏にある場合は、
    // 非表示のままになる（実測: 診断ログの vis=hidden）。ウィンドウも前面に出す。
    await chrome.windows.update(tab.windowId, { focused: true, ...(wasMinimized ? { state: "normal" } : {}) });
  } catch (e) {
    await restoreActiveTab(restore);
    throw e;
  }
  return restore;
}

/**
 * 要約の前に前面だったタブとウィンドウへ戻す。閉じられていれば何もしない。
 * @param {RestoreTarget | null} restore 戻す先
 * @returns {Promise<void>}
 */
async function restoreActiveTab(restore) {
  if (restore === null) return;
  // 利用者が要約中にタブやウィンドウを閉じていても、残りの戻し処理を続ける。
  if (restore.tabId !== null) await chrome.tabs.update(restore.tabId, { active: true }).catch(() => {});
  if (restore.windowId !== null) await chrome.windows.update(restore.windowId, { focused: true }).catch(() => {});
  if (restore.reminimizeWindowId !== null) {
    await chrome.windows.update(restore.reminimizeWindowId, { state: "minimized" }).catch(() => {});
  }
}

/**
 * タブのコンテンツスクリプトが応答するまで待つ。
 * ログイン画面へ飛ばされた場合は、待たずに未ログインとして失敗させる。
 * @param {number} tabId タブ ID
 * @returns {Promise<void>}
 */
async function waitForDriver(tabId) {
  const deadline = Date.now() + PAGE_READY_MS;
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId);
    const url = tabUrl(tab);
    if (url.startsWith("https://accounts.google.com/")) {
      throw new EngineError("NOT_LOGGED_IN", "Gemini にログインしていません。Gemini のタブでログインしてください");
    }
    if (tab.status === "complete" && url.startsWith(GEMINI_ORIGIN)) {
      try {
        const res = await chrome.tabs.sendMessage(tabId, { type: "gemini-ping" });
        if (res?.ok) return;
      } catch {
        // コンテンツスクリプトがまだ注入されていない。待って再試行する。
      }
    }
    await sleep(500);
  }
  throw new EngineError("PAGE_NOT_READY", "Gemini のページを開けませんでした");
}

/**
 * 要約のために作ったタブを閉じ、保存した ID も消す（次回は findOwnedTab が古い ID を拾わない）。
 * 閉じられなくても要約の結果は返すので、例外にはせず警告だけ残す。
 * @param {number} tabId 閉じるタブの ID
 */
async function closeCreatedTab(tabId) {
  try {
    await chrome.tabs.remove(tabId);
  } catch (e) {
    console.warn("Gemini のタブを閉じられませんでした:", e);
  }
  await chrome.storage.local.remove(TAB_KEY).catch((e) => console.warn("タブ ID の削除に失敗:", e));
}

/**
 * Gemini のタブを使って動画を要約する。timeoutMs は、タブの準備から応答の完了までの全体の上限（FR-017）。
 * 同時に2つ呼ばない前提（直列化は ST2 のキューが担う）。
 * @param {string} videoUrl 要約する YouTube 動画の URL
 * @param {{timeoutMs: number}} options 全体の上限
 * @returns {Promise<string>} Gemini の応答テキスト（分割前）
 * @throws {EngineError} 失敗時。拡張機能 API の失敗（タブが閉じられた等）は TAB_LOST に包む
 */
export async function summarize(videoUrl, { timeoutMs }) {
  // 応答を待つ間、拡張機能 API を定期的に呼ぶ（service worker の停止に備えた対策）。
  // 停止は実測では起きなかった（plan/U-notes.md T106）が、軽い呼び出しなので残している（plan/DECISIONS.md ST2）。
  const keepAlive = setInterval(() => {
    chrome.runtime.getPlatformInfo();
  }, KEEPALIVE_MS);
  const deadline = Date.now() + timeoutMs;
  let restore = null;
  /** 今回の要約のために拡張機能が作ったタブ。終了時に閉じる（利用者の既存タブは対象外）。 */
  let createdTabId = null;
  let timer;
  const timedOut = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new EngineError("TIMEOUT", "Gemini の応答が時間内に完了しませんでした")), timeoutMs);
  });
  const run = async () => {
    const tabId = await prepareTab((id) => {
      createdTabId = id;
    });
    restore = await activateForRendering(tabId);
    await waitForDriver(tabId);
    const res = await chrome.tabs.sendMessage(tabId, {
      type: "gemini-ask",
      prompt: buildPrompt(videoUrl),
      // 絶対時刻で渡す（ドライバの待ちは入力欄の待ちのあとに始まるため、相対時間では全体の上限を超える）。
      deadlineAt: Math.max(deadline - DRIVER_MARGIN_MS, Date.now() + DRIVER_MARGIN_MS),
    });
    if (!res?.ok) throw new EngineError(res?.error?.code ?? "UNKNOWN", res?.error?.message ?? "原因不明のエラー");
    return res.text;
  };
  try {
    return await Promise.race([run(), timedOut]);
  } catch (e) {
    const reason = e && e.message ? e.message : e;
    if (e instanceof EngineError) throw e;
    throw new EngineError("TAB_LOST", `Gemini のタブの操作に失敗しました（タブが閉じられた可能性があります）: ${reason}`);
  } finally {
    clearTimeout(timer);
    clearInterval(keepAlive);
    await restoreActiveTab(restore);
    // 元のタブへ戻してから閉じる（先に閉じると、ブラウザが別のタブを選んでしまう）。
    if (createdTabId !== null) await closeCreatedTab(createdTabId);
  }
}
