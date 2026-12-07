// INV-US1-05: ストア・拡張機能の表示に使うアイコンが、4サイズの PNG として揃っていることを固定する。
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";

const SIZES = [16, 32, 48, 128];
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * PNG の IHDR から幅と高さを読む。
 * @param {Buffer} png PNG のバイト列
 * @returns {{width: number, height: number}}
 */
function pngSize(png) {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test("INV-US1-05: icons/ に 16・32・48・128 の PNG が在り、それぞれの寸法を持つ", () => {
  for (const size of SIZES) {
    const url = new URL(`../icons/icon${size}.png`, import.meta.url);
    assert.ok(existsSync(url), `icon${size}.png が無い`);
    const png = readFileSync(url);
    assert.ok(png.subarray(0, 8).equals(PNG_SIGNATURE), `icon${size}.png は PNG ではない`);
    assert.strictEqual(png.toString("latin1", 12, 16), "IHDR");
    assert.deepStrictEqual(pngSize(png), { width: size, height: size });
  }
});

