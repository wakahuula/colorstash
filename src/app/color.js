// Color Stash: pure color maths.
//
// No DOM, no storage, no state. Hex values travel through the app as six
// uppercase digits without a hash; formatHex() adds the hash for display and CSS.

// ── Parsing and formatting ───────────────────────

// Everything that is not a hex digit is dropped, which also strips a leading "#".
// Nothing beyond that has to be special-cased: the first replace already removed
// every character the second one used to look for.
export function sanitizeHex(value) {
  return String(value).replace(/[^0-9a-f]/gi, "").slice(0, 6).toUpperCase();
}

export function isValidHex(color) {
  return /^[0-9A-F]{3}([0-9A-F]{3})?$/.test(sanitizeHex(color));
}

export function normalizeHex(color) {
  const sanitized = sanitizeHex(color);
  if (sanitized.length === 3) {
    return sanitized.split("").map((c) => c + c).join("");
  }
  return sanitized.padEnd(6, "0");
}

export function formatHex(color) {
  return `#${normalizeHex(color)}`;
}

export function hexToRgbString(color) {
  const n = normalizeHex(color);
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

// Byte-space mix toward `target`. Predictable and monotonic in lightness, which
// an OKLab mix would also be, at lower cost.
export function mixHex(color, target, amount) {
  const from = normalizeHex(color);
  const to = normalizeHex(target);
  const channel = (i) => {
    const a = parseInt(from.slice(i, i + 2), 16);
    const b = parseInt(to.slice(i, i + 2), 16);
    return Math.round(a + (b - a) * amount).toString(16).padStart(2, "0").toUpperCase();
  };
  return [0, 2, 4].map(channel).join("");
}

// ── HSL ──────────────────────────────────────────

export function hexToHsl(color) {
  const n = normalizeHex(color);
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0, s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / delta + 2) / 6;
    else h = ((r - g) / delta + 4) / 6;
  }

  return { h: h * 360, s, l };
}

export function hexToHslString(color) {
  const { h, s, l } = hexToHsl(color);
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0").toUpperCase();
  return `${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// ── Contrast (WCAG 2.x) ──────────────────────────

export function relativeLuminance(color) {
  const n = normalizeHex(color);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(n.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(lumA, lumB) {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function gradeForRatio(ratio) {
  if (ratio >= 7) return { label: "AAA", tone: "pass" };
  if (ratio >= 4.5) return { label: "AA", tone: "pass" };
  if (ratio >= 3) return { label: "AA Large", tone: "" };
  return { label: "Fail", tone: "fail" };
}

// ── OKLab / OKLCH (Björn Ottosson's matrices) ─────

export function hexToOklab(hex) {
  const n = normalizeHex(hex);
  const [lr, lg, lb] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function hexToOklch(hex) {
  const { L, a, b } = hexToOklab(hex);
  const C = Math.sqrt(a * a + b * b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

// Inverse of hexToOklab. Returns channels that may fall outside [0,1] when the
// requested color is outside the sRGB gamut; oklchToHexClamped handles that.
function oklchToLinearSrgb({ L, C, H }) {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const linearToSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function oklchInGamut({ L, C, H }) {
  return oklchToLinearSrgb({ L, C, H }).every(
    (c) => linearToSrgb(c) >= -1e-4 && linearToSrgb(c) <= 1 + 1e-4
  );
}

// Binary search on chroma: at a given lightness and hue, some saturations simply
// do not exist in sRGB. Pulling chroma down until it fits is the only way to keep
// a hue while forcing a luminance.
export function oklchToHexClamped({ L, C, H }) {
  let lo = 0;
  let hi = C;
  if (!oklchInGamut({ L, C, H })) {
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (oklchInGamut({ L, C: mid, H })) lo = mid;
      else hi = mid;
    }
    C = lo;
  }
  return oklchToLinearSrgb({ L, C, H })
    .map((c) => Math.max(0, Math.min(255, Math.round(linearToSrgb(c) * 255))))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export function hexToOklchString(color) {
  const { L, C, H } = hexToOklch(color);
  // Below this chroma the hue is floating-point noise, so print a stable zero.
  const hue = C < 0.0005 ? 0 : H;
  return `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(3)} ${hue.toFixed(1)})`;
}

// ── Derived colors ───────────────────────────────

// Black or white, whichever reads better on `color`. The worse case of the two
// is about 4.58:1, so text in this ink clears WCAG AA on every background.
export function inkFor(color) {
  const lum = relativeLuminance(color);
  return contrastRatio(lum, 0) >= contrastRatio(lum, 1) ? "000000" : "FFFFFF";
}

// Four tints, the color itself, four shades, as a mix toward white (positive) or
// black (negative). Shades go deeper than tints because mixing toward black
// darkens perceptually faster than mixing toward white lightens.
const RAMP_MIXES = [0.8, 0.6, 0.4, 0.2, 0, -0.15, -0.3, -0.5, -0.7];

export function shadeRamp(color) {
  const base = normalizeHex(color);
  const steps = [];
  for (const amount of RAMP_MIXES) {
    const hex = amount === 0 ? base : mixHex(base, amount > 0 ? "FFFFFF" : "000000", Math.abs(amount));
    // White has no tints and black has no shades. Skip steps that change nothing.
    if ((amount !== 0 && hex === base) || steps.some((step) => step.hex === hex)) continue;
    const label = amount === 0
      ? "Base"
      : `${amount > 0 ? "Tint" : "Shade"} ${Math.round(Math.abs(amount) * 100)}%`;
    steps.push({ hex, label });
  }
  return steps;
}

const HARMONIES = [
  { name: "Complementary", offsets: [0, 180] },
  { name: "Analogous", offsets: [-30, 0, 30] },
  { name: "Triadic", offsets: [0, 120, 240] },
  { name: "Split complementary", offsets: [0, 150, 210] },
];

// Under this chroma a hue rotation yields colors nobody can tell apart.
const NEUTRAL_CHROMA = 0.02;

// Rotates the hue in OKLCH, which keeps perceived lightness steady where HSL
// drifts. Returns [] for neutrals, which have no usable hue.
export function harmonies(color) {
  const base = normalizeHex(color);
  const { L, C, H } = hexToOklch(base);
  if (C < NEUTRAL_CHROMA) return [];
  return HARMONIES.map(({ name, offsets }) => ({
    name,
    colors: offsets.map((offset) =>
      offset === 0 ? base : oklchToHexClamped({ L, C, H: (H + offset + 360) % 360 })),
  }));
}
