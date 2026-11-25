$(function () {
  console.log("TVer script.js started");
  // 文字列配列に特定の文字列を格納
  var targetTitles = [
    "相席食堂 【TVer限定配信　特典映像】TVerアワード特別賞　受賞コメント",
  ];

  // 視聴済み（進捗100%）と対象タイトルの一覧項目（li）を、見えなくするCSSを1つ入れる。
  // 項目は visibility で隠すだけで高さは保たれる。高さが変わらないので、サイトの次ページ取得
  // （末尾が見えると発生する）は起きず、後から読み込まれた項目も挿入時点で隠れる。
  // 進捗バー本体は Thumbnail部品の <span style="width: 100%;">。Progressbar_/Track_ には一致させない
  // カードのルートclassは画面ごとに変わる（EpisodeCard_root__ / ContentCard_root__ など）ため、
  // サムネイル部品の Thumbnail_progress__ / img[alt] を含む li を対象にする
  var rules = [
    "li:has([class*='Thumbnail_progress__'][style*='width: 100%']) { visibility: hidden !important; }"
  ];
  targetTitles.forEach(function (title) {
    // 属性値の引用符とバックスラッシュをエスケープしてから埋め込む
    var escaped = title.replace(/["\\]/g, "\\$&");
    rules.push('li:has(img[alt="' + escaped + '"]) { visibility: hidden !important; }');
  });

  // 二重に注入されても1つだけにする
  if (!document.getElementById("tver-watch-remover")) {
    $("<style>").attr("id", "tver-watch-remover").text(rules.join("\n")).appendTo("head");
  }
});
