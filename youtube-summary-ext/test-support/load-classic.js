// クラシックスクリプト（content_scripts に直接並べるファイル）を、node:vm で読み込むテスト用の補助。
// 読み込んだスクリプトは globalThis.__ytSummary に関数を公開する。
import { readFileSync } from "node:fs";
import vm from "node:vm";

/**
 * 指定したソースを、新しい実行環境で順に実行し、公開された __ytSummary を返す。
 * @param {string[]} relativePaths プロジェクトルートからの相対パス
 * @param {Record<string, any>} [globals] 実行環境に置く値（chrome の代わりなど）
 * @returns {Record<string, Function>} 公開された関数
 */
export function loadClassic(relativePaths, globals = {}) {
  const context = vm.createContext({ ...globals });
  for (const path of relativePaths) {
    vm.runInContext(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), context);
  }
  return context.__ytSummary;
}

/**
 * vm の別の実行環境で作られたオブジェクトは、プロトタイプが違い deepStrictEqual で一致しない。JSON を通して同じ realm の値にする。
 * @param {any} value 比べたい値
 * @returns {any} 同じ内容の、この realm の値
 */
export const plain = (value) => JSON.parse(JSON.stringify(value));
