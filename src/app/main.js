// Color Stash: entry point. Owns the current color and everything derived from it,
// and wires the other modules together.

import {
  contrastRatio, formatHex, gradeForRatio, harmonies, hexToHslString, hexToOklchString,
  hexToRgbString, inkFor, isValidHex, normalizeHex, relativeLuminance, sanitizeHex, shadeRamp,
} from "./color.js";
import { initHexle } from "./hexle.js";
import { initImagePalette } from "./image-palette.js";
import { addColors, importFromHash, inStash, initStash, markActive, stashEntries } from "./stash.js";
import { announce, copyText, icon, notify, readStorage, renderStrip, writeStorage } from "./ui.js";

const DEFAULT_COLOR = "446CCF";
const COLOR_KEY = "colorStashCurrent";
const THEME_KEY = "colorStashTheme";
const TINT_KEY = "colorStashLiveTheme";
const MAX_RECENT = 8;

const root = document.documentElement;
const stage = document.getElementById("stage");
const colorInput = document.getElementById("colorInput");
const pickerInput = document.getElementById("colorPickerInput");
const eyeDropperButton = document.getElementById("eyeDropperButton");
const saveButton = document.getElementById("saveButton");
const saveLabel = document.getElementById("saveLabel");
const recentEl = document.getElementById("recent");
const recentStrip = document.getElementById("recentStrip");
const scaleStrip = document.getElementById("scaleStrip");
const harmonyList = document.getElementById("harmonyList");
const harmonyNote = document.getElementById("harmonyNote");
const harmonyTemplate = document.getElementById("harmonyTemplate");
const contrastList = document.getElementById("contrastList");
const themeButton = document.getElementById("themeButton");
const tintButton = document.getElementById("tintButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

const VALUES = [
  [document.getElementById("rgbValue"), hexToRgbString],
  [document.getElementById("hslValue"), hexToHslString],
  [document.getElementById("oklchValue"), hexToOklchString],
];

let current = null;
let settled = null; // the last color that was chosen on purpose, not dragged across
let recent = [];
let shortHexTimer = 0;

// ── Current color ────────────────────────────────

// `settle: false` is for a value still in motion, such as a drag in the picker.
function setColor(hex, { settle = true, syncInput = true } = {}) {
  clearTimeout(shortHexTimer);
  current = normalizeHex(hex);
  if (syncInput) {
    colorInput.value = current;
    colorInput.removeAttribute("aria-invalid");
  }
  renderColor();
  if (settle) settleColor();
}

function settleColor() {
  if (current === settled) return;
  if (settled) {
    recent = [settled, ...recent.filter((hex) => hex !== settled && hex !== current)].slice(0, MAX_RECENT);
  }
  settled = current;
  writeStorage(COLOR_KEY, current);
  renderRecent();
}

function useColor(hex) {
  setColor(hex);
  announce(`${formatHex(hex)} selected`);
}

function renderColor() {
  const value = formatHex(current);
  root.style.setProperty("--current", value);
  root.style.setProperty("--ink", formatHex(inkFor(current)));
  pickerInput.value = value.toLowerCase();
  for (const [button, format] of VALUES) button.textContent = format(current);

  renderStrip(scaleStrip, shadeRamp(current).map((step) => ({ ...step, current: step.label === "Base" })), useColor);
  renderHarmonies();
  renderContrast();
  renderSaved();
  markActive(current);
}

function renderSaved() {
  saveLabel.textContent = inStash(current) ? "Saved" : "Save";
  saveButton.classList.toggle("is-saved", inStash(current));
}

function renderRecent() {
  recentEl.hidden = !recent.length;
  renderStrip(recentStrip, recent.map((hex) => ({ hex })), useColor);
}

function renderHarmonies() {
  const groups = harmonies(current);
  harmonyNote.hidden = groups.length > 0;
  harmonyList.hidden = !groups.length;

  groups.forEach(({ name, colors }, index) => {
    let row = harmonyList.children[index];
    if (!row) {
      row = harmonyTemplate.content.firstElementChild.cloneNode(true);
      harmonyList.append(row);
    }
    row.querySelector(".harmony-name").textContent = name;
    renderStrip(
      row.querySelector(".strip"),
      colors.map((hex) => ({ hex, current: hex === current })),
      useColor
    );
    const save = row.querySelector("button.save-set");
    save.setAttribute("aria-label", `Save ${name.toLowerCase()} colors`);
    save.title = `Save ${name.toLowerCase()} colors`;
    save.onclick = () => addColors(colors.map((hex) => ({ hex, name: "" })));
  });
}

// The current color as text on white, on black and on every saved color.
function renderContrast() {
  const lum = relativeLuminance(current);
  const fixed = [{ hex: "FFFFFF", name: "White" }, { hex: "000000", name: "Black" }];
  const saved = stashEntries().filter(({ hex }) => !fixed.some((entry) => entry.hex === hex));
  const backgrounds = [...fixed, ...saved].filter(({ hex }) => hex !== current);

  contrastList.replaceChildren(...backgrounds.map(({ hex, name }) => {
    // Round down, so 4.496 never reads as "4.50" next to a failing grade.
    const ratio = contrastRatio(lum, relativeLuminance(hex));
    const grade = gradeForRatio(ratio);

    const item = document.createElement("li");
    item.className = "contrast-item";

    const sample = document.createElement("span");
    sample.className = "contrast-sample";
    sample.style.backgroundColor = formatHex(hex);
    sample.textContent = "Aa";
    sample.setAttribute("aria-hidden", "true");

    const background = document.createElement("span");
    background.className = "contrast-on";
    background.textContent = name || formatHex(hex);

    const number = document.createElement("span");
    number.className = "contrast-ratio";
    number.textContent = `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;

    const badge = document.createElement("span");
    badge.className = `contrast-grade ${grade.tone}`.trim();
    badge.textContent = grade.label;

    item.append(sample, background, number, badge);
    return item;
  }));
}

// ── Actions ──────────────────────────────────────

function saveCurrent() {
  if (!isValidHex(colorInput.value)) {
    notify("Use 3 or 6 hex digits", "error");
    return;
  }
  setColor(colorInput.value);
  addColors([{ hex: current, name: "" }]);
}

const copyCurrent = () => copyText(formatHex(current));

function randomColor() {
  useColor(Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0"));
}

// ── Input ────────────────────────────────────────

function handleInput() {
  clearTimeout(shortHexTimer);
  const raw = colorInput.value;
  const clean = sanitizeHex(raw);
  if (raw !== clean) {
    // Writing the value moves the caret to the end, so put it back.
    const caret = sanitizeHex(raw.slice(0, colorInput.selectionStart)).length;
    colorInput.value = clean;
    colorInput.setSelectionRange(caret, caret);
  }

  colorInput.removeAttribute("aria-invalid");
  if (clean.length === 6) {
    setColor(clean, { settle: false, syncInput: false });
  } else if (clean.length === 3) {
    // "446" is a color and also half of "446CCF". Wait for a pause.
    shortHexTimer = setTimeout(() => setColor(clean, { settle: false, syncInput: false }), 400);
  } else {
    colorInput.setAttribute("aria-invalid", "true");
  }
}

// Leaving the field commits what is there. Half a value falls back to the color on
// screen, so the headline never disagrees with the rest of the page.
function commitInput() {
  setColor(isValidHex(colorInput.value) ? colorInput.value : current);
}

function handlePaste(event) {
  if (event.target !== colorInput && event.target.closest?.("input")) return;
  const hex = parseCssColor(event.clipboardData.getData("text"));
  if (!hex) return; // the field handles it as plain typing
  event.preventDefault();
  useColor(hex);
}

// Any color CSS understands: rgb(), hsl(), oklch(), names, or a whole declaration
// such as "color: #446ccf;". Returns null for everything else.
function parseCssColor(text) {
  const value = text.trim().replace(/^[\w-]+\s*:\s*/, "").replace(/;$/, "").trim();
  if (!value || value.length > 80) return null;
  if (/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return normalizeHex(value);
  if (!CSS.supports("color", value) || /^(?:currentcolor|inherit|initial|unset|revert|revert-layer|transparent)$|var\(/i.test(value)) return null;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
  if (!a) return null;
  return [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function setupEyeDropper() {
  if (typeof window.EyeDropper !== "function") return;
  eyeDropperButton.hidden = false;
  eyeDropperButton.addEventListener("click", async () => {
    try {
      const { sRGBHex } = await new window.EyeDropper().open();
      const hex = parseCssColor(sRGBHex);
      if (hex) useColor(hex);
    } catch {
      // Closed without picking.
    }
  });
}

function handleShortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (document.querySelector("dialog[open]")) return;
  if (event.target.closest?.("input, [role='menu']")) return;
  const action = { s: saveCurrent, c: copyCurrent, r: randomColor }[event.key.toLowerCase()];
  if (!action) return;
  event.preventDefault();
  action();
}

// ── Theme ────────────────────────────────────────
// The inline script in index.html applies both settings before first paint.

let theme = { dark: "dark", light: "light" }[readStorage(THEME_KEY)] || "system";
let tinted = readStorage(TINT_KEY) === "true";

const resolvedTheme = () => (theme === "system" ? (systemDark.matches ? "dark" : "light") : theme);

function applyTheme() {
  const resolved = resolvedTheme();
  root.dataset.theme = resolved;
  themeMeta.content = resolved === "dark" ? "#111113" : "#f3f3f5";
  const [name, label] = {
    system: ["monitor", "Match system"],
    dark: ["moon", "Dark"],
    light: ["sun", "Light"],
  }[theme];
  themeButton.replaceChildren(icon(name));
  themeButton.setAttribute("aria-label", `Theme: ${label}`);
  themeButton.title = `Theme: ${label}`;
  return label;
}

function cycleTheme() {
  // From "system" go to the opposite of what is showing, so a click always changes something.
  const opposite = systemDark.matches ? "light" : "dark";
  theme = theme === "system" ? opposite : theme === opposite ? (systemDark.matches ? "dark" : "light") : "system";
  writeStorage(THEME_KEY, theme === "system" ? null : theme);
  notify(`Theme: ${applyTheme()}`);
}

function applyTint() {
  root.dataset.tint = tinted ? "on" : "off";
  tintButton.setAttribute("aria-pressed", String(tinted));
}

function toggleTint() {
  tinted = !tinted;
  writeStorage(TINT_KEY, String(tinted));
  applyTint();
}

// ── Updates ──────────────────────────────────────

// The worker serves one complete version from its cache, so a new version waits
// until the user agrees to reload. Skipped on localhost, where a cache-first worker
// hides every edit. Open /?sw to test it there.
async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (isLocal && !new URLSearchParams(location.search).has("sw")) return;

  const offerUpdate = (worker) => notify("A new version is ready", "", {
    label: "Reload",
    onClick: () => {
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
      worker.postMessage("skip-waiting");
    },
  });

  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
      });
    });
  } catch {
    // The app works without it, just not offline.
  }
}

// ── Start ────────────────────────────────────────

colorInput.addEventListener("input", handleInput);
colorInput.addEventListener("focus", () => colorInput.select());
colorInput.addEventListener("blur", commitInput);
colorInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") saveCurrent();
  if (event.key === "Escape") {
    colorInput.value = settled;
    colorInput.blur();
  }
});
document.addEventListener("paste", handlePaste);
pickerInput.addEventListener("input", () => setColor(pickerInput.value, { settle: false }));
pickerInput.addEventListener("change", settleColor);
for (const [button, format] of VALUES) {
  button.addEventListener("click", () => copyText(format(current)));
}
saveButton.addEventListener("click", saveCurrent);
document.getElementById("copyButton").addEventListener("click", copyCurrent);
document.getElementById("randomButton").addEventListener("click", randomColor);
document.getElementById("saveScaleButton").addEventListener("click", () => {
  addColors(shadeRamp(current).map(({ hex }) => ({ hex, name: "" })));
});
themeButton.addEventListener("click", cycleTheme);
tintButton.addEventListener("click", toggleTint);
systemDark.addEventListener("change", applyTheme);
document.addEventListener("keydown", handleShortcut);
setupEyeDropper();

applyTheme();
applyTint();
initStash({
  onUse: useColor,
  onChange: () => {
    if (!current) return; // first render, before there is a color
    renderContrast();
    renderSaved();
  },
});

const linked = importFromHash();
const remembered = readStorage(COLOR_KEY);
setColor(linked || (isValidHex(remembered || "") ? remembered : DEFAULT_COLOR));
stage.classList.add("is-ready"); // color transitions only from here on
window.addEventListener("hashchange", () => {
  const hex = importFromHash();
  if (hex) useColor(hex);
});

initImagePalette({ onUse: useColor });
initHexle({ quiet: !!linked });
registerServiceWorker();
