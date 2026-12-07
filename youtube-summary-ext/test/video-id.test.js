// T201: videoIdFromUrl の不変条件（INV-ST2-01・02）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { videoIdFromUrl } from "../src/shared/video-id.js";

const ID = "dQw4w9WgXcQ";

test("INV-ST2-01: watch?v= / youtu.be / shorts の URL から同じ動画IDを取り出す", () => {
  assert.strictEqual(videoIdFromUrl(`https://www.youtube.com/watch?v=${ID}`), ID);
  assert.strictEqual(videoIdFromUrl(`https://youtu.be/${ID}`), ID);
  assert.strictEqual(videoIdFromUrl(`https://www.youtube.com/shorts/${ID}`), ID);
  assert.strictEqual(videoIdFromUrl(`https://m.youtube.com/watch?v=${ID}`), ID);
});

test("INV-ST2-01: t= やリスト指定などの付加パラメータがあっても同じIDになる", () => {
  assert.strictEqual(videoIdFromUrl(`https://www.youtube.com/watch?v=${ID}&t=42s&list=PLabc&index=3`), ID);
  assert.strictEqual(videoIdFromUrl(`https://www.youtube.com/watch?list=PLabc&v=${ID}`), ID);
  assert.strictEqual(videoIdFromUrl(`https://youtu.be/${ID}?t=10`), ID);
  assert.strictEqual(videoIdFromUrl(`https://www.youtube.com/shorts/${ID}?feature=share`), ID);
});

test("INV-ST2-02: 動画ではない URL（チャンネル・検索・トップ・他サイト・不正な文字列）は null", () => {
  for (const url of [
    "https://www.youtube.com/",
    "https://www.youtube.com/@someone",
    "https://www.youtube.com/results?search_query=abc",
    "https://www.youtube.com/playlist?list=PLabc",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?v=short",
    "https://example.com/watch?v=" + ID,
    "https://notyoutube.com/watch?v=" + ID,
    "not a url",
    "",
  ]) {
    assert.strictEqual(videoIdFromUrl(url), null, url);
  }
});
