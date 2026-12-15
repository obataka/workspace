// PNG の IHDR を読むテスト用の補助（アイコンの寸法の検査で共有する）。
import { readFileSync } from "node:fs";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * PNG ファイルの署名を確かめ、IHDR から幅と高さを返す。
 * @param {URL} url PNG ファイルの場所
 * @returns {{width: number, height: number}} 画像の寸法
 * @throws {Error} PNG でない場合
 */
export function readPngSize(url) {
  const png = readFileSync(url);
  if (!png.subarray(0, 8).equals(PNG_SIGNATURE) || png.toString("latin1", 12, 16) !== "IHDR") throw new Error(`PNG ではない: ${url}`);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
