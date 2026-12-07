// T202: clampPosition の不変条件（INV-ST2-03・04）を固定する。
import { test } from "node:test";
import assert from "node:assert";
import { loadClassic, plain } from "../test-support/load-classic.js";

// position.js は、content_scripts に直接並べるクラシックスクリプト（動的 import を避けるため）。
const { clampPosition } = loadClassic(["src/shared/position.js"]);

const VIEW = { width: 1000, height: 700 };
const MARGIN = 8;

/** 小窓が画面の四辺の余白の内側に収まっているか。 */
const fits = (p, size) =>
  p.left >= MARGIN && p.top >= MARGIN && p.left + size.width <= VIEW.width - MARGIN && p.top + size.height <= VIEW.height - MARGIN;

test("INV-ST2-03: 小窓が画面に収まる限り、どこをクリックしても四辺からはみ出さない", () => {
  const size = { width: 380, height: 300 };
  for (const x of [0, 1, 500, 619, 620, 999, 1000]) {
    for (const y of [0, 1, 350, 399, 400, 699, 700]) {
      const p = clampPosition({ x, y }, size, VIEW);
      assert.ok(fits(p, size), `click (${x},${y}) -> (${p.left},${p.top})`);
    }
  }
});

test("INV-ST2-03: 画面の中央付近なら、クリック位置のすぐ近く（右下）に置く", () => {
  const p = clampPosition({ x: 100, y: 100 }, { width: 380, height: 300 }, VIEW);
  assert.ok(p.left >= 100 && p.left <= 130 && p.top >= 100 && p.top <= 130, JSON.stringify(p));
});

test("INV-ST2-04: 小窓が画面より大きくても、左上は画面内（余白の位置）に置く", () => {
  const p = clampPosition({ x: 900, y: 650 }, { width: 2000, height: 1500 }, VIEW);
  assert.deepStrictEqual(plain(p), { left: MARGIN, top: MARGIN });
});
