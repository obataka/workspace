// T301: player-menu.js（YouTube 独自メニューへの差し込み）の不変条件（INV-ST3-01・02）を固定する。
// player-menu.js はクラシックスクリプトで import できないため、node:vm に偽の DOM を渡して実ファイルを実行する。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../src/content/player-menu.js", import.meta.url), "utf8");
const MARKER = "data-yt-summary-item";
const MENU_SELECTOR = ".ytp-contextmenu .ytp-panel-menu";

/** 最小限の偽の要素。querySelector は、属性セレクタ [data-yt-summary-item] だけを解釈する。 */
function fakeElement(tag) {
  const el = {
    tag,
    className: "",
    textContent: "",
    attrs: new Map(),
    children: [],
    listeners: {},
    setAttribute(k, v) {
      el.attrs.set(k, v);
    },
    addEventListener(type, fn) {
      el.listeners[type] = fn;
    },
    append(...cs) {
      el.children.push(...cs);
    },
    appendChild(c) {
      el.children.push(c);
      return c;
    },
    querySelector(sel) {
      const m = /^\[([\w-]+)\]$/.exec(sel);
      return (m && el.children.find((c) => c.attrs?.has(m[1]))) ?? null;
    },
  };
  return el;
}

/** 偽の document。list が null なら、独自メニューが無い状態。 */
function fakeDocument(list, order = []) {
  const doc = {
    listeners: [],
    dispatched: [],
    body: { dispatchEvent: (e) => (doc.dispatched.push(e), order.push("close")) },
    addEventListener: (type, fn, capture) => doc.listeners.push({ type, fn, capture }),
    createElement: fakeElement,
    querySelector: (sel) => (sel === MENU_SELECTOR ? list : null),
  };
  return doc;
}

/** player-menu.js を、偽の環境で1回実行する。 */
function load({ pathname = "/watch", href = "https://www.youtube.com/watch?v=dQw4w9WgXcQ", list = fakeElement("div"), sendMessage } = {}) {
  const sent = [];
  const order = []; // 「メニューを閉じる」と「依頼を送る」の呼び出し順
  const timers = [];
  const document = fakeDocument(list, order);
  const warnings = [];
  const context = {
    window: {},
    document,
    location: { href, pathname },
    MouseEvent: class {
      constructor(type) {
        this.type = type;
      }
    },
    chrome: { runtime: { sendMessage: (m) => (order.push("send"), sendMessage ? sendMessage(m) : (sent.push(m), Promise.resolve())) } },
    setTimeout: (fn, delay) => timers.push({ fn, delay }),
    console: { warn: (...a) => warnings.push(a), error: () => {} },
    // i18n.js（manifest で player-menu.js より前に読み込まれる）の t() の代わり。キー名をそのまま返す。
    __ytSummary: { t: (key) => key },
  };
  vm.runInNewContext(SOURCE, context);
  return { context, document, sent, order, timers, warnings, list, installMenuItem: context.window.__ytSummaryPlayerMenu.installMenuItem };
}

/** プレーヤー上（またはプレーヤー外）の右クリックを発火する。 */
function rightClick(env, inPlayer = true) {
  const handler = env.document.listeners.find((l) => l.type === "contextmenu");
  handler.fn({ target: { closest: (sel) => (inPlayer && sel === ".html5-video-player" ? {} : null) } });
}

/** プレーヤー上で右クリックし、予約された差し込み（リトライ）を全部実行する。 */
function openMenu(env) {
  rightClick(env);
  env.timers.forEach((t) => t.fn());
}

test("INV-ST3-01: 同じメニューに何回呼んでも、項目は1つしか追加されない", () => {
  const { installMenuItem, list, document } = load();
  assert.strictEqual(installMenuItem(document, () => {}), true);
  assert.strictEqual(installMenuItem(document, () => {}), false, "2回目は追加しない");
  assert.strictEqual(installMenuItem(document, () => {}), false);
  assert.strictEqual(list.children.length, 1);
  assert.ok(list.children[0].attrs.has(MARKER), "目印の属性が付く");
});

test("INV-ST3-01: 右クリックの後のリトライ（複数回）でも、項目は1つだけ", () => {
  const env = load();
  rightClick(env);
  rightClick(env); // 続けて2回右クリック
  env.timers.forEach((t) => t.fn());
  assert.strictEqual(env.list.children.length, 1);
});

test("INV-ST3-01: 同じファイルを2回実行（二重注入）しても、contextmenu のリスナーは1つ", () => {
  const env = load();
  vm.runInNewContext(SOURCE, env.context); // 同じ context で再実行
  assert.strictEqual(env.document.listeners.filter((l) => l.type === "contextmenu").length, 1);
});

test("INV-ST3-01: 追加した項目は、ytp-menuitem のクラス・role=menuitem・ラベル（文言キー menuSummarize）を持つ", () => {
  const { installMenuItem, list, document } = load();
  installMenuItem(document, () => {});
  const item = list.children[0];
  assert.strictEqual(item.className, "ytp-menuitem");
  assert.strictEqual(item.attrs.get("role"), "menuitem");
  assert.ok(JSON.stringify(item.children.map((c) => c.textContent)).includes("menuSummarize"), "ラベルは辞書の menuSummarize から引く");
});

test("INV-ST3-01: 右クリックの対象がプレーヤー外なら何もせず、再生ページ以外（ホーム等）のプレーヤーにも差し込まない", () => {
  const outside = load();
  rightClick(outside, false);
  assert.strictEqual(outside.timers.length, 0, "プレーヤー外では予約もしない");
  const home = load({ pathname: "/" });
  rightClick(home);
  assert.strictEqual(home.timers.length, 0, "ホームのプレーヤー（ミニプレーヤー等）には差し込まない");
  const shorts = load({ pathname: "/shorts/dQw4w9WgXcQ" });
  rightClick(shorts);
  assert.ok(shorts.timers.length > 0, "shorts は対象");
});

test("T301: 項目を選ぶと、現在の URL を {type:'summarize', url} で依頼し、メニューを閉じる合図を送る", () => {
  const env = load();
  openMenu(env);
  const item = env.list.children[0];
  item.listeners.click();
  // vm の別の実行環境で作られたオブジェクトは、プロトタイプが違うので JSON で比べる。
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.sent)), [{ type: "summarize", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }]);
  assert.strictEqual(env.document.dispatched[0].type, "click", "メニュー外のクリックを送る");
});

test("T301: キーボード（Enter/Space）で選べる。ただし押しっぱなし（repeat）では繰り返さず、既定動作を止める", () => {
  const env = load();
  openMenu(env);
  const item = env.list.children[0];
  let prevented = 0;
  let stopped = 0;
  const key = (k, repeat) => ({ key: k, repeat, preventDefault: () => prevented++, stopPropagation: () => stopped++ });
  item.listeners.keydown(key("Enter", false));
  item.listeners.keydown(key(" ", false));
  item.listeners.keydown(key("Enter", true));
  item.listeners.keydown(key("a", false));
  assert.strictEqual(env.sent.length, 2, "repeat と他のキーでは依頼しない");
  assert.strictEqual(prevented, 3, "処理したキーと repeat は既定動作を止める");
  assert.strictEqual(stopped, 3);
});

test("INV-ST3-02: メニューの構造が想定と違っても、例外を投げず、何も追加しない（原因は警告に残す）", () => {
  const env = load();
  const { installMenuItem } = env;
  // (a) 独自メニューが無い（警告は出さない。想定内）
  assert.strictEqual(installMenuItem(fakeDocument(null), () => {}), false);
  assert.strictEqual(env.warnings.length, 0, "メニューが無いだけなら警告しない");
  // (b) querySelector が例外を投げる
  const throwingDoc = { createElement: fakeElement, querySelector: () => { throw new Error("構造が違う"); } };
  assert.strictEqual(installMenuItem(throwingDoc, () => {}), false);
  // (c) appendChild が例外を投げる
  const brokenList = { ...fakeElement("div"), appendChild: () => { throw new Error("追加できない"); } };
  assert.strictEqual(installMenuItem(fakeDocument(brokenList), () => {}), false);
  // (d) document 自体が壊れている
  assert.strictEqual(installMenuItem(null, () => {}), false);
  assert.ok(env.warnings.length >= 3, "握りつぶさず、警告として残す");
});

test("T301: 拡張機能の再読み込み後の古いタブ（sendMessage が同期で例外）でも、例外を投げずにメニューを閉じる", () => {
  const env = load({ sendMessage: () => { throw new Error("Extension context invalidated."); } });
  openMenu(env);
  assert.doesNotThrow(() => env.list.children[0].listeners.click());
  assert.strictEqual(env.document.dispatched.length, 1, "依頼に失敗してもメニューは閉じる");
  assert.ok(env.warnings.length >= 1);
});

test("INV-ST3-01: 再生ページの判定は右クリックのたびに行う（ページ内遷移の後に、読み込み時の値で固定されない）", () => {
  const env = load({ pathname: "/" });
  rightClick(env);
  assert.strictEqual(env.timers.length, 0, "ホームでは予約しない");
  env.context.location.pathname = "/watch"; // ページ内遷移で再生ページへ
  rightClick(env);
  assert.ok(env.timers.length > 0, "遷移後の再生ページでは予約する");
  const before = env.timers.length;
  env.context.location.pathname = "/watchXXX";
  rightClick(env);
  assert.strictEqual(env.timers.length, before, "/watch に前方一致するだけのパスは対象外");
});

test("T301: 再生ページで差し込んだ項目が残っていても、再生ページ以外（ホーム等）で選ぶと依頼しない（メニューは閉じる）", () => {
  const env = load();
  openMenu(env);
  env.context.location.pathname = "/"; // ページ内遷移でホームへ。差し込んだ項目は残っている
  env.list.children[0].listeners.click();
  assert.strictEqual(env.sent.length, 0, "動画を決められないので依頼しない");
  assert.deepStrictEqual(env.order, ["close"], "メニューは閉じる");
});

test("T301: 項目を選ぶと、メニューを閉じてから依頼を送る（呼び出しの順序）", () => {
  const env = load();
  openMenu(env);
  env.list.children[0].listeners.click();
  assert.deepStrictEqual(env.order, ["close", "send"]);
});

test("T301: 依頼の送信が非同期に失敗（reject）しても、警告に残し、例外にしない", async () => {
  const env = load({ sendMessage: () => Promise.reject(new Error("receiving end does not exist")) });
  openMenu(env);
  assert.doesNotThrow(() => env.list.children[0].listeners.click());
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.ok(env.warnings.length >= 1);
});
