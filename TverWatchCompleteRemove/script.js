$(function () {
  console.log("TVer script.js started");
  // 文字列配列に特定の文字列を格納
  var targetTitles = [
    "相席食堂 【TVer限定配信　特典映像】TVerアワード特別賞　受賞コメント",
  ];

  // 取得完了の判定: 読み込み中の表示が無く、カードの追加がこの時間途切れたら全ページ取得済みとみなす
  var SETTLE_MS = 1000;
  // 通信が遅い場合でも、この時間を超えたら途中でも表示する（遅れて届いた分は後段の監視で消す）
  var MAX_WAIT_MS = 30000;
  var CARD_SELECTOR = "[class*='EpisodeCard_root__'], [class*='ContentCard_root__']";
  // マイページの一覧は、同じ親の下に「一覧の floor（MyPageFloorSections_floor__）」「取得中だけ出る floor（カードの仮表示
  // ContentCardSkeleton_root__ を含む）」「末尾の監視要素（空の div。画面に入ると TVer が次ページを取得する）」の順に並ぶ。
  // この親までの階層は TVer の改修で変わったことがあるため、floor を直下に持つ要素を起点にして深さに依存しない
  var LOADING_SELECTOR = "[class*='FloorSections_floor__']:has([class*='CardSkeleton_root__'])";
  var SENTINEL_SELECTOR = ":has(> [class*='FloorSections_floor__']) > div:last-child:empty";
  // アイコンを押した画面。TVer は画面移動でページを読み込み直さないため、移動を URL の変化で検知して処理を止める
  var START_URL = location.href;
  var INITIAL_ATTR = "data-tver-watch-initial";
  var SPINNER_ID = "tver-watch-spinner";

  function removeWatched() {
    if ($(CARD_SELECTOR).length > 0) {
      // 動画単位の要素に付与されているclass（画面により EpisodeCard_root__ / ContentCard_root__）
      $(CARD_SELECTOR).each(function () {
        // 進捗バー本体（Thumbnail部品の <span style="width:N%">）。Progressbar_/Track_ には一致させない
        var progressBar = $(this).find("[class*='Thumbnail_progress__']").get(0);

        if (progressBar && parseFloat(progressBar.style.width) >= 100) {
          $(this).closest("li").remove();
          return; // 削除済みなので次のカードへ
        }

        // ハッシュ付きclassに依存しないよう img[alt] で取得（視聴しても100%にならない動画の除外用）
        var imageAlt = $(this).find("img[alt]").get(0);
        if (imageAlt && targetTitles.includes(imageAlt.alt)) {
          $(this).closest("li").remove();
        }
      });
    }
  }

  // 表示後に遅れて届いた項目にも同じ処理をかける。処理は1フレームに1回へまとめる
  function watchLateItems() {
    if (window.__tverWatchRemoverObserver) return;
    var scheduled = false;
    var observer = window.__tverWatchRemoverObserver = new MutationObserver(function () {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(function () {
        scheduled = false;
        // 画面を移動したら監視を止める。残すと、戻ったときに取得中の目隠しが無いまま「削除→一覧が縮む→次ページ取得」が繰り返され、
        // 移動先の画面のカードまで消してしまう。もう一度アイコンを押せば、取得の流れから改めて始まる
        if (location.href !== START_URL) {
          observer.disconnect();
          window.__tverWatchRemoverObserver = null;
          return;
        }
        removeWatched();
      });
    });
    window.__tverWatchRemoverObserver.observe(document.body, { childList: true, subtree: true });
  }

  // 取得中に再度クリックされても、処理を重ねない
  if (window.__tverWatchRemoverLoading) return;
  window.__tverWatchRemoverLoading = true;

  // 今見えているカードに印を付け、取得中に追加されたカードだけを隠せるようにする
  $(CARD_SELECTOR).closest("li").attr(INITIAL_ATTR, "");

  // 取得中は画面を一切変えない:
  // - 監視要素を画面左上に固定し、一覧を動かさずに最終ページまで取得させる
  // - 取得中に追加されたカードと、読み込み中の表示は隠す
  var hiddenNewCards = CARD_SELECTOR.split(", ").map(function (card) {
    return "li:has(" + card + "):not([" + INITIAL_ATTR + "])";
  }).join(", ");
  var loadingStyle = $("<style>").text([
    SENTINEL_SELECTOR + " { position: fixed !important; top: 0 !important; left: 0 !important; width: 1px !important; height: 1px !important; pointer-events: none !important; }",
    hiddenNewCards + ", " + LOADING_SELECTOR + " { display: none !important; }",
    // 処理中のローディングアイコン。fixed で重ねるだけなので一覧のレイアウトは動かない
    "#" + SPINNER_ID + " { position: fixed; top: 50%; left: 50%; width: 48px; height: 48px; margin: -24px 0 0 -24px; box-sizing: border-box; border: 4px solid rgba(128, 128, 128, 0.3); border-top-color: #1e90ff; border-radius: 50%; animation: tver-watch-spin 0.8s linear infinite; z-index: 10000; pointer-events: none; }",
    "@keyframes tver-watch-spin { to { transform: rotate(360deg); } }"
  ].join("\n")).appendTo("head");
  var spinner = $("<div>").attr({ id: SPINNER_ID, role: "status", "aria-label": "視聴済みの動画を非表示にしています" }).appendTo("body");

  var settleTimer = null;
  var maxTimer = null;
  var loadingObserver = new MutationObserver(function (mutations) {
    var cardAdded = mutations.some(function (m) {
      return Array.prototype.some.call(m.addedNodes, function (node) {
        return node.nodeType === 1 && ($(node).is(CARD_SELECTOR) || $(node).find(CARD_SELECTOR).length > 0);
      });
    });
    // 取得中に画面を移動したら、待たずに終える
    if (location.href !== START_URL) finish();
    else if (cardAdded || document.querySelector(LOADING_SELECTOR)) restartSettleTimer();
  });

  function restartSettleTimer() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(function () {
      // 読み込み中の表示が残っていれば、まだ取得の途中
      if (document.querySelector(LOADING_SELECTOR)) restartSettleTimer();
      else finish();
    }, SETTLE_MS);
  }

  function finish() {
    clearTimeout(settleTimer);
    clearTimeout(maxTimer);
    loadingObserver.disconnect();
    var stayed = location.href === START_URL;
    // 消してから表示する。視聴済みが一度も描画されないようにするための順序
    if (stayed) removeWatched();
    spinner.remove();
    loadingStyle.remove();
    $("[" + INITIAL_ATTR + "]").removeAttr(INITIAL_ATTR);
    window.__tverWatchRemoverLoading = false;
    if (stayed) watchLateItems();
  }

  loadingObserver.observe(document.body, { childList: true, subtree: true });
  restartSettleTimer();
  maxTimer = setTimeout(finish, MAX_WAIT_MS);
});
