import test from "node:test";
import assert from "node:assert/strict";

import { dominantColors, downsampleSize } from "../src/app/quantize.js";

const pixels = (...runs) => runs.flatMap(([rgba, count]) => Array.from({ length: count }, () => rgba)).flat();

test("dominantColors finds flat regions, light to dark", () => {
  const data = pixels([[0, 0, 0, 255], 50], [[255, 255, 255, 255], 50]);
  assert.deepEqual(dominantColors(data, 2), ["FFFFFF", "000000"]);
});

test("dominantColors skips transparent pixels and duplicates", () => {
  assert.deepEqual(dominantColors(pixels([[255, 0, 0, 0], 20]), 6), []);
  assert.deepEqual(dominantColors(pixels([[255, 0, 0, 255], 20], [[0, 255, 0, 10], 20]), 6), ["FF0000"]);
});

test("downsampleSize keeps wide images usable", () => {
  const { w, h } = downsampleSize(4000, 300);
  assert.ok(w * h >= 10000 && h >= 48, `${w}x${h}`);
});
