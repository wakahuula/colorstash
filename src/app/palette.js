// Color Stash: what a palette is, and every format it can be written in.
//
// Pure, like color.js. A palette is an array of { hex, name }, newest first.

import { hexToOklchString, isValidHex, normalizeHex } from "./color.js";

export function toStashEntry(value) {
  const raw = typeof value === "string" ? value : value && value.hex;
  if (!isValidHex(raw)) return null;
  const name = value && typeof value.name === "string" ? value.name.trim() : "";
  return { hex: normalizeHex(raw), name };
}

// Prepends new colors (newest-first), dedupes by hex, and fills empty names from
// incoming. Returns { entries, added } where `entries` is the new full stash.
export function mergeStashEntries(existing, incoming) {
  const byHex = new Map(existing.map((entry) => [entry.hex, entry]));
  const fresh = [];

  incoming.forEach((entry) => {
    const hit = byHex.get(entry.hex);
    if (hit) {
      if (!hit.name && entry.name) hit.name = entry.name;
      return;
    }
    const created = { hex: entry.hex, name: entry.name };
    byHex.set(entry.hex, created);
    fresh.push(created);
  });

  return { entries: [...fresh, ...existing], added: fresh.length };
}

// Turns a color's name into a token-safe slug. Diacritics are decomposed and
// dropped rather than treated as separators, so "Grün" becomes "grun" and not
// "gr-n". Scripts without a Latin form (CJK, Cyrillic) fall back to the index
// prefix. Transliterating those would need a data table this app does not carry.
export function slugify(value, prefix, index) {
  const base = String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!base) return `${prefix}-${index + 1}`;
  // SCSS variables and several token tools reject names that start with a digit.
  return /^[0-9]/.test(base) ? `${prefix}-${base}` : base;
}

export function paletteSlugs(entries, prefix) {
  const seen = new Set();
  return entries.map((entry, index) => {
    const base = slugify(entry.name, prefix, index);
    let slug = base;
    for (let n = index + 1; seen.has(slug); n++) slug = `${base}-${n}`;
    seen.add(slug);
    return slug;
  });
}

// ── Share links ──────────────────────────────────

// HEX~name pairs joined by commas. Names are percent-encoded one by one, so a
// comma or tilde inside a name cannot break the split.
export function encodePalette(entries) {
  return entries.map(({ hex, name }) => `${hex}~${encodeURIComponent(name).replace(/~/g, "%7E")}`).join(",");
}

export function decodePalette(hash) {
  return hash.replace(/^#/, "").split(",").map((part) => {
    const [hex, name = ""] = part.split("~");
    // Plain anchors such as #main must not import as a color.
    if (!/^(?:#|%23)?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
    try {
      return toStashEntry({ hex: decodeURIComponent(hex), name: decodeURIComponent(name) });
    } catch {
      return null; // malformed percent-encoding
    }
  }).filter(Boolean);
}

// ── Files ────────────────────────────────────────

export function toPaletteFile(entries) {
  return JSON.stringify({
    generator: "Color Stash",
    colors: entries.map(({ hex, name }) => ({ hex: `#${hex}`, name })),
  }, null, 2);
}

// Accepts the export above or a bare array. Throws on anything else.
export function parsePaletteFile(text) {
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : parsed && parsed.colors;
  if (!Array.isArray(list)) throw new Error("missing colors array");
  return list.map(toStashEntry).filter(Boolean);
}

// ── Code formats ─────────────────────────────────

const block = (head, lines) => `${head} {\n${lines.join("\n")}\n}`;

export const CODE_FORMATS = {
  css: {
    label: "CSS variables",
    build: (rows) => block(":root", rows.map((r) => `  --${r.slug}: #${r.hex};`)),
  },
  oklch: {
    label: "OKLCH variables",
    build: (rows) => block(":root", rows.map((r) => `  --${r.slug}: ${hexToOklchString(r.hex)};`)),
  },
  scss: {
    label: "SCSS variables",
    build: (rows) => rows.map((r) => `$${r.slug}: #${r.hex};`).join("\n"),
  },
  tailwind4: {
    label: "a Tailwind v4 theme",
    // v4 reads colors from the --color-* namespace, so unnamed colors must not
    // come out as --color-color-1.
    build: (rows) => block("@theme", rows.map((r) => `  --color-${r.slug.replace(/^color-(?=[0-9])/, "")}: #${r.hex};`)),
  },
  tailwind3: {
    label: "a Tailwind v3 config",
    build: (rows) => `/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
${rows.map((r) => `        '${r.slug}': '#${r.hex}',`).join("\n")}
      },
    },
  },
};`,
  },
  tokens: {
    label: "design tokens",
    build: (rows) => JSON.stringify({
      color: Object.fromEntries(rows.map((r) => [r.slug, {
        $type: "color",
        $value: `#${r.hex}`,
        ...(r.name ? { $description: r.name } : {}),
      }])),
    }, null, 2),
  },
};

export function paletteToCode(entries, format) {
  const slugs = paletteSlugs(entries, "color");
  return CODE_FORMATS[format].build(entries.map((entry, i) => ({ ...entry, slug: slugs[i] })));
}
