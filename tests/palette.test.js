import test from "node:test";
import assert from "node:assert/strict";

import {
  CODE_FORMATS, decodePalette, encodePalette, mergeStashEntries, paletteSlugs,
  paletteToCode, parsePaletteFile, slugify, toPaletteFile, toStashEntry,
} from "../src/app/palette.js";

test("toStashEntry accepts both the legacy string and the object form", () => {
  assert.deepEqual(toStashEntry("446CCF"), { hex: "446CCF", name: "" });
  assert.deepEqual(toStashEntry("#fff"), { hex: "FFFFFF", name: "" });
  assert.deepEqual(toStashEntry({ hex: "446CCF", name: "  Brand  " }), { hex: "446CCF", name: "Brand" });
  assert.deepEqual(toStashEntry({ hex: "446CCF" }), { hex: "446CCF", name: "" });
  assert.equal(toStashEntry("nope"), null);
  assert.equal(toStashEntry({}), null);
  assert.equal(toStashEntry(null), null);
});

test("mergeStashEntries prepends, dedupes and backfills names", () => {
  const existing = [{ hex: "AAAAAA", name: "Old" }];

  const added = mergeStashEntries(existing, [{ hex: "BBBBBB", name: "New" }]);
  assert.equal(added.added, 1);
  assert.deepEqual(added.entries.map((e) => e.hex), ["BBBBBB", "AAAAAA"]);

  const dupe = mergeStashEntries(existing, [{ hex: "AAAAAA", name: "ignored" }]);
  assert.equal(dupe.added, 0);
  assert.deepEqual(dupe.entries.map((e) => e.hex), ["AAAAAA"]);
  assert.equal(dupe.entries[0].name, "Old", "an existing name must win");

  const backfill = mergeStashEntries([{ hex: "CCCCCC", name: "" }], [{ hex: "CCCCCC", name: "Filled" }]);
  assert.equal(backfill.added, 0);
  assert.equal(backfill.entries[0].name, "Filled", "an empty name gets filled from the import");

  const empty = mergeStashEntries([], []);
  assert.deepEqual(empty.entries, []);
  assert.equal(empty.added, 0);
});

test("slugify transliterates diacritics instead of splitting on them", () => {
  // The regression this guards: "Grün" used to become "gr-n".
  assert.equal(slugify("Grün", "color", 0), "grun");
  assert.equal(slugify("Café Crème", "color", 0), "cafe-creme");
  assert.equal(slugify("Måns", "color", 0), "mans");
  assert.equal(slugify("Ångström", "color", 0), "angstrom");
  assert.equal(slugify("Brand Blue", "color", 0), "brand-blue");
  assert.equal(slugify("  --Trimmed--  ", "color", 0), "trimmed");
  // No Latin form available: fall back rather than emit an empty slug.
  assert.equal(slugify("青", "color", 2), "color-3");
  assert.equal(slugify("", "color", 0), "color-1");
  assert.equal(slugify(null, "color", 4), "color-5");
});

test("paletteSlugs dedupes collisions by index", () => {
  const entries = [
    { hex: "AAAAAA", name: "Blue" },
    { hex: "BBBBBB", name: "Blue" },
    { hex: "CCCCCC", name: "" },
    { hex: "DDDDDD", name: "Grün" },
  ];
  assert.deepEqual(paletteSlugs(entries, "color"), ["blue", "blue-2", "color-3", "grun"]);
});

test("slugs never start with a digit and never collide", () => {
  assert.equal(slugify("500", "color", 0), "color-500");
  const names = ["Red 3", "Red", "Red", "Red"].map((name) => ({ hex: "AAAAAA", name }));
  const slugs = paletteSlugs(names, "color");
  assert.equal(new Set(slugs).size, 4, slugs.join());
});

test("share links survive separators, emoji and accents in names", () => {
  const entries = [
    { hex: "446CCF", name: "Sea, deep ~ blue" },
    { hex: "FFFFFF", name: "" },
    { hex: "1F6F54", name: "Grün 🌲 100%" },
  ];
  assert.deepEqual(decodePalette(`#${encodePalette(entries)}`), entries);
});

test("share links accept the old format and ignore everything else", () => {
  assert.deepEqual(decodePalette("#446CCF,FF6B35").map((e) => e.hex), ["446CCF", "FF6B35"]);
  assert.deepEqual(decodePalette("#main"), []);
  assert.deepEqual(decodePalette(""), []);
  assert.deepEqual(decodePalette("#446CCF~%E0%A4%A"), []);
});

test("palette files round-trip, and anything else throws", () => {
  const entries = [{ hex: "446CCF", name: "Brand" }];
  assert.deepEqual(parsePaletteFile(toPaletteFile(entries)), entries);
  assert.deepEqual(parsePaletteFile('["#fff", "nope"]'), [{ hex: "FFFFFF", name: "" }]);
  assert.throws(() => parsePaletteFile("{}"));
  assert.throws(() => parsePaletteFile("null"));
  assert.throws(() => parsePaletteFile("not json"));
});

test("paletteToCode writes every format", () => {
  const entries = [{ hex: "446CCF", name: "Brand" }, { hex: "FFFFFF", name: "" }];
  assert.equal(paletteToCode(entries, "css"), ":root {\n  --brand: #446CCF;\n  --color-2: #FFFFFF;\n}");
  assert.equal(paletteToCode(entries, "scss"), "$brand: #446CCF;\n$color-2: #FFFFFF;");
  assert.equal(paletteToCode(entries, "tailwind4"), "@theme {\n  --color-brand: #446CCF;\n  --color-2: #FFFFFF;\n}");
  assert.match(paletteToCode(entries, "oklch"), /--brand: oklch\(55\.4% 0\.159 265\.1\);/);
  assert.match(paletteToCode(entries, "tailwind3"), /'brand': '#446CCF',/);
  assert.equal(JSON.parse(paletteToCode(entries, "tokens")).color.brand.$value, "#446CCF");
  for (const format of Object.keys(CODE_FORMATS)) assert.ok(CODE_FORMATS[format].label);
});
