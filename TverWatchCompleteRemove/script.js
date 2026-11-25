$(function () {
  console.log("TVer script.js started");
  // 文字列配列に特定の文字列を格納
  var targetTitles = [
    "相席食堂 【TVer限定配信　特典映像】TVerアワード特別賞　受賞コメント",
  ];

  // カードのルートclassは画面ごとに変わる（EpisodeCard_root__ / ContentCard_root__ など）ため、
  // 一覧の1件（li）を、サムネイル部品 Thumbnail_thumbnail__ を含む要素で特定する
  $("li:has([class*='Thumbnail_thumbnail__'])").each(function () {
    // 進捗バー本体（Thumbnail部品の <span style="width:N%">）。Progressbar_/Track_ には一致させない
    var progressBar = $(this).find("[class*='Thumbnail_progress__']").get(0);

    if (progressBar && parseFloat(progressBar.style.width) >= 100) {
      $(this).remove();
      return; // 削除済みなので次の項目へ
    }

    // ハッシュ付きclassに依存しないよう img[alt] で取得（視聴しても100%にならない動画の除外用）
    var imageAlt = $(this).find("img[alt]").get(0);
    if (imageAlt && targetTitles.includes(imageAlt.alt)) {
      $(this).remove();
    }
  });
});
