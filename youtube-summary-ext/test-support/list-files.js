import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * ディレクトリ配下のファイルを再帰的に列挙する（テスト共通）。
 * @param {string} root プロジェクトルートの絶対パス
 * @param {string} dir プロジェクトルートからの相対パス
 * @returns {string[]} プロジェクトルートからの相対パス（区切りは /）
 */
export function listFiles(root, dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? listFiles(root, path) : [path];
  });
}
