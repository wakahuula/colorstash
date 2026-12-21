import test from "node:test";
import assert from "node:assert/strict";

import {
  contrastRatio, formatHex, gradeForRatio, harmonies, hexToHsl, hexToHslString, hexToOklab,
  hexToOklch, hexToOklchString, hexToRgbString, hslToHex, inkFor, isValidHex, mixHex,
  normalizeHex, oklchToHexClamped, relativeLuminance, sanitizeHex, shadeRamp,
} from "../src/app/color.js";

const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: got ${actual}, want ${expected} ±${tolerance}`);

test("sanitizeHex keeps only hex digits and caps at six", () => {
  assert.equal(sanitizeHex("#446CCF"), "446CCF");
  assert.equal(sanitizeHex("446ccf"), "446CCF");
  assert.equal(sanitizeHex("44 66 CF"), "4466CF");
  assert.equal(sanitizeHex("#1A1A1A1A1A1A"), "1A1A1A");
  assert.equal(sanitizeHex(""), "");
  assert.equal(sanitizeHex("zzz"), "");
  assert.equal(sanitizeHex(123), "123");
});

test("isValidHex accepts 3 and 6 digits only", () => {
  assert.equal(isValidHex("FFF"), true);
  assert.equal(isValidHex("#446CCF"), true);
  assert.equal(isValidHex("446CCF"), true);
  assert.equal(isValidHex("FF"), false);
  assert.equal(isValidHex("FFFF"), false);
  assert.equal(isValidHex("GGGGGG"), false);
  assert.equal(isValidHex(""), false);
  // Over-long input is truncated by sanitizeHex before the pattern is applied,
  // so this is true: the contract is "the first six hex digits are valid", not
  // "the string is exactly three or six characters". Every caller sanitizes
  // first, so the length can never reach here from the UI.
  assert.equal(isValidHex("FFFFFFF"), true);
  assert.equal(isValidHex("GGGGGGG"), false);
});

test("normalizeHex expands 3 digits and zero-pads short input", () => {
  assert.equal(normalizeHex("FFF"), "FFFFFF");
  assert.equal(normalizeHex("446CCF"), "446CCF");
  // Only exactly three digits expand. Four is not a valid CSS hex length, so it
  // falls through to zero padding, and isValidHex rejects it before that value
  // is ever committed as a color.
  assert.equal(normalizeHex("#1a1a"), "1A1A00");
  assert.equal(normalizeHex("4"), "400000");
  assert.equal(normalizeHex(""), "000000");
});

test("formatHex always yields a leading hash and six digits", () => {
  assert.equal(formatHex("fff"), "#FFFFFF");
  assert.equal(formatHex("446CCF"), "#446CCF");
  assert.equal(formatHex("#abc"), "#AABBCC");
});

test("hexToRgbString", () => {
  assert.equal(hexToRgbString("446CCF"), "rgb(68, 108, 207)");
  assert.equal(hexToRgbString("FFFFFF"), "rgb(255, 255, 255)");
  assert.equal(hexToRgbString("000000"), "rgb(0, 0, 0)");
});

test("mixHex interpolates in byte space toward the target", () => {
  assert.equal(mixHex("000000", "FFFFFF", 1), "FFFFFF");
  assert.equal(mixHex("000000", "FFFFFF", 0), "000000");
  assert.equal(mixHex("000000", "FFFFFF", 0.5), "808080");
  assert.equal(mixHex("FFFFFF", "000000", 1), "000000");
  assert.equal(mixHex("FFFFFF", "000000", 0), "FFFFFF");
  // amount 0.8 toward white from the ramp's darkest shade of #1A1A1A
  assert.equal(mixHex("1A1A1A", "FFFFFF", 0.8), "D1D1D1");
});

test("hexToHsl on the primaries and achromatics", () => {
  const white = hexToHsl("FFFFFF");
  assert.equal(white.h, 0);
  assert.equal(white.s, 0);
  assert.equal(white.l, 1);

  const black = hexToHsl("000000");
  assert.equal(black.s, 0);
  assert.equal(black.l, 0);

  const red = hexToHsl("FF0000");
  near(red.h, 0, 1e-9, "red hue");
  near(red.s, 1, 1e-9, "red saturation");
  near(red.l, 0.5, 1e-9, "red lightness");

  const green = hexToHsl("00FF00");
  near(green.h, 120, 1e-9, "green hue");

  const blue = hexToHsl("0000FF");
  near(blue.h, 240, 1e-9, "blue hue");
});

test("hslToHex inverts hexToHsl for the primaries", () => {
  assert.equal(hslToHex(0, 1, 0.5), "FF0000");
  assert.equal(hslToHex(120, 1, 0.5), "00FF00");
  assert.equal(hslToHex(240, 1, 0.5), "0000FF");
  assert.equal(hslToHex(0, 0, 1), "FFFFFF");
  assert.equal(hslToHex(0, 0, 0), "000000");
});

test("hexToHslString rounds for display", () => {
  // 223, not 220. The old hardcoded placeholder in index.html said 220 and was
  // simply wrong. #446CCF is hue 222.73.
  assert.equal(hexToHslString("446CCF"), "hsl(223, 59%, 54%)");
  assert.equal(hexToHslString("FFFFFF"), "hsl(0, 0%, 100%)");
  assert.equal(hexToHslString("000000"), "hsl(0, 0%, 0%)");
});

test("relativeLuminance matches the WCAG reference points", () => {
  near(relativeLuminance("000000"), 0, 1e-12, "black");
  near(relativeLuminance("FFFFFF"), 1, 1e-12, "white");
  // Published reference value for mid grey.
  near(relativeLuminance("808080"), 0.2158605, 1e-6, "mid grey");
  near(relativeLuminance("446CCF"), 0.1645906, 1e-6, "the app's default blue");
});

test("contrastRatio is symmetric and reaches 21 at the extremes", () => {
  assert.equal(contrastRatio(0, 1), 21);
  assert.equal(contrastRatio(1, 0), 21);
  assert.equal(contrastRatio(0.5, 0.5), 1);
  assert.equal(contrastRatio(0.2, 0.6), contrastRatio(0.6, 0.2));
});

test("gradeForRatio maps the WCAG thresholds", () => {
  assert.deepEqual(gradeForRatio(7), { label: "AAA", tone: "pass" });
  assert.deepEqual(gradeForRatio(4.5), { label: "AA", tone: "pass" });
  assert.deepEqual(gradeForRatio(3), { label: "AA Large", tone: "" });
  assert.deepEqual(gradeForRatio(2.99), { label: "Fail", tone: "fail" });
  assert.deepEqual(gradeForRatio(21), { label: "AAA", tone: "pass" });
});

test("hexToOklab puts white and black at the documented corners", () => {
  const white = hexToOklab("FFFFFF");
  near(white.L, 1, 1e-6, "white L");
  near(white.a, 0, 1e-6, "white a");
  near(white.b, 0, 1e-6, "white b");

  const black = hexToOklab("000000");
  near(black.L, 0, 1e-6, "black L");

  // Mid grey sits near L = 0.6 in OKLab, which is the point of the space.
  near(hexToOklab("808080").L, 0.5998, 1e-3, "mid grey L");
});

test("hexToOklch gives achromatic colors zero chroma", () => {
  // Not exactly zero: the OKLab transform leaves ~4e-8 of floating-point residue
  // on pure white, so this asserts "effectively zero" rather than bit equality.
  near(hexToOklch("FFFFFF").C, 0, 1e-6, "white chroma");
  near(hexToOklch("000000").C, 0, 1e-6, "black chroma");
  near(hexToOklch("FF0000").C, 0.2576833, 1e-6, "red chroma");
});

test("oklchToHexClamped inverts hexToOklch", () => {
  // Round-trip is the strongest check available: if the inverse matrices or the
  // gamut search were wrong, these would not land back on the input.
  for (const hex of ["FF0000", "00FF00", "0000FF", "FFFFFF", "000000",
                     "446CCF", "808080", "1D3557", "F1FAEE", "E63946"]) {
    assert.equal(oklchToHexClamped(hexToOklch(hex)), hex, `round trip ${hex}`);
  }
});

test("oklchToHexClamped pulls chroma down instead of clipping channels", () => {
  // Far outside sRGB at this lightness: the channels would be negative or over
  // 1, so chroma has to give rather than the result clipping to a flat color.
  const wild = oklchToHexClamped({ L: 0.5, C: 0.9, H: 30 });
  assert.match(wild, /^[0-9A-F]{6}$/);
  const { C } = hexToOklch(wild);
  assert.ok(C < 0.9, `chroma must be reduced, got ${C}`);
  assert.ok(C > 0, "some chroma should survive");
});

test("hexToOklchString prints a stable hue for grays", () => {
  assert.equal(hexToOklchString("446CCF"), "oklch(55.4% 0.159 265.1)");
  assert.equal(hexToOklchString("808080"), "oklch(60.0% 0.000 0.0)");
});

test("inkFor clears AA on every gray and on saturated colors", () => {
  const samples = Array.from({ length: 256 }, (_, v) => v.toString(16).padStart(2, "0").repeat(3));
  samples.push("FF0000", "00FF00", "0000FF", "FF00FF", "446CCF", "E4572E");
  for (const hex of samples) {
    const ratio = contrastRatio(relativeLuminance(hex), relativeLuminance(inkFor(hex)));
    assert.ok(ratio >= 4.5, `${hex} only reaches ${ratio.toFixed(2)}:1`);
  }
});

test("shadeRamp keeps the color as Base and collapses duplicates", () => {
  const ramp = shadeRamp("446CCF");
  assert.equal(ramp.length, 9);
  assert.deepEqual(ramp[4], { hex: "446CCF", label: "Base" });
  for (const extreme of ["FFFFFF", "000000"]) {
    const hexes = shadeRamp(extreme).map((step) => step.hex);
    assert.equal(hexes.length, new Set(hexes).size, `${extreme} repeats a step`);
    assert.ok(shadeRamp(extreme).some((step) => step.hex === extreme && step.label === "Base"), `${extreme} has no Base`);
  }
});

test("harmonies contain the color itself, and neutrals have none", () => {
  const groups = harmonies("446CCF");
  assert.deepEqual(groups.map((g) => g.colors.length), [2, 3, 3, 3]);
  for (const { name, colors } of groups) {
    assert.ok(colors.includes("446CCF"), name);
    assert.equal(new Set(colors).size, colors.length, name);
  }
  assert.deepEqual(harmonies("808080"), []);
  assert.deepEqual(harmonies("F2EDE4"), []);
});
