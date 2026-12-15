// INV-US1-05: ストア・拡張機能の表示に使うアイコンが、4サイズの PNG として揃っていることを固定する。
import { test } from "node:test";
import assert from "node:assert";
import { existsSync } from "node:fs";
import { readPngSize } from "../test-support/png.js";

const SIZES = [16, 32, 48, 128];

test("INV-US1-05: icons/ に 16・32・48・128 の PNG が在り、それぞれの寸法を持つ", () => {
  for (const size of SIZES) {
    const url = new URL(`../icons/icon${size}.png`, import.meta.url);
    assert.ok(existsSync(url), `icon${size}.png が無い`);
    assert.deepStrictEqual(readPngSize(url), { width: size, height: size });
  }
});

