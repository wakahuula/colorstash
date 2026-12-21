// Color Stash: the saved palette. Owns the list, its storage and its rows.

import { formatHex, normalizeHex } from "./color.js";
import {
  CODE_FORMATS, decodePalette, encodePalette, mergeStashEntries,
  paletteToCode, parsePaletteFile, toPaletteFile, toStashEntry,
} from "./palette.js";
import { announce, copyText, notify, readStorage, setupMenu, writeStorage } from "./ui.js";

const STORAGE_KEY = "savedColorStash";

const listEl = document.getElementById("savedColors");
const emptyEl = document.getElementById("stashEmpty");
const countEl = document.getElementById("stashCount");
const rowTemplate = document.getElementById("stashRowTemplate");
const shareButton = document.getElementById("shareButton");
const exportButton = document.getElementById("exportButton");
const moreButton = document.getElementById("moreButton");
const clearItem = document.getElementById("clearItem");
const importFileInput = document.getElementById("importFileInput");

let entries = load();
let rows = new Map(); // hex → row element
let activeHex = null;
let onUse = () => {};
let onChange = () => {};

const plural = (n) => `${n} color${n === 1 ? "" : "s"}`;

export function initStash(handlers) {
  ({ onUse, onChange } = handlers);

  shareButton.addEventListener("click", share);
  setupMenu(exportButton, document.getElementById("exportMenu"), (format) => {
    if (format === "file") downloadFile();
    else copyText(paletteToCode(entries, format), `Copied ${plural(entries.length)} as ${CODE_FORMATS[format].label}`);
  });
  setupMenu(moreButton, document.getElementById("moreMenu"), (value) => {
    if (value === "import") importFileInput.click();
    else clear();
  });
  document.getElementById("emptyImportButton").addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", () => {
    const [file] = importFileInput.files;
    importFileInput.value = ""; // so the same file can be picked again
    if (file) importFile(file);
  });

  // Another tab changed the stash. Without this, the next save here would write
  // the old list back and silently drop whatever the other tab added.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    entries = load();
    render();
  });

  render();
}

// ── State ────────────────────────────────────────

function load() {
  try {
    const parsed = JSON.parse(readStorage(STORAGE_KEY));
    return Array.isArray(parsed) ? mergeStashEntries([], parsed.map(toStashEntry).filter(Boolean)).entries : [];
  } catch {
    return [];
  }
}

function commit(next) {
  entries = next;
  render();
  persist();
}

function persist() {
  if (!writeStorage(STORAGE_KEY, JSON.stringify(entries))) {
    notify("Couldn't save. Browser storage is full or blocked.", "error");
  }
}

export const stashEntries = () => entries;
export const inStash = (hex) => entries.some((entry) => entry.hex === hex);

// Adds colors on top and offers an undo. Returns how many were new.
export function addColors(incoming, message = (n) => (
  incoming.length === 1 ? `Saved ${formatHex(incoming[0].hex)}` : `Saved ${plural(n)}`
)) {
  const known = new Set(entries.map((entry) => entry.hex));
  const { entries: next, added } = mergeStashEntries(entries, incoming);
  if (!added) {
    // Names from the import may still have filled gaps.
    commit(next);
    notify(incoming.length === 1
      ? `${formatHex(incoming[0].hex)} is already in your stash`
      : "All of these are already in your stash");
    return 0;
  }

  commit(next);
  notify(message(added), "success", {
    label: "Undo",
    onClick: () => {
      const fresh = new Set(incoming.map((entry) => entry.hex).filter((hex) => !known.has(hex)));
      commit(entries.filter((entry) => !fresh.has(entry.hex)));
      announce("Undone");
    },
  });
  return added;
}

function remove(hex) {
  const index = entries.findIndex((entry) => entry.hex === hex);
  if (index < 0) return;
  const entry = entries[index];
  const hadFocus = rows.get(hex).contains(document.activeElement);

  commit(entries.filter((other) => other !== entry));
  if (hadFocus) {
    const neighbor = listEl.children[Math.min(index, entries.length - 1)];
    (neighbor ? neighbor.querySelector(".delete-button") : moreButton).focus();
  }

  notify(`Deleted ${entry.name || formatHex(hex)}`, "success", {
    label: "Undo",
    onClick: () => {
      if (inStash(hex)) return;
      commit([...entries.slice(0, index), entry, ...entries.slice(index)]);
      announce(`Restored ${formatHex(hex)}`);
    },
  });
}

function clear() {
  const previous = entries;
  commit([]);
  notify(`Deleted ${plural(previous.length)}`, "success", {
    label: "Undo",
    onClick: () => {
      // Keep whatever was saved since, on top.
      commit(mergeStashEntries(previous, entries).entries);
      announce(`Restored ${plural(previous.length)}`);
    },
  });
}

function rename(hex, name) {
  const entry = entries.find((other) => other.hex === hex);
  if (!entry || entry.name === name) return;
  entry.name = name;
  persist();
  onChange();
  announce(name ? `Named ${formatHex(hex)} ${name}` : `Removed the name of ${formatHex(hex)}`);
}

// ── Rows ─────────────────────────────────────────

function render() {
  const focused = document.activeElement;
  const next = new Map();
  for (const entry of entries) {
    const row = rows.get(entry.hex) || createRow(entry.hex);
    const nameInput = row.querySelector(".stash-name");
    if (nameInput !== focused) nameInput.value = entry.name;
    next.set(entry.hex, row);
  }
  rows = next;
  listEl.replaceChildren(...rows.values());
  // Re-inserting a node drops its focus.
  if (focused && focused !== document.activeElement && listEl.contains(focused)) focused.focus();

  const isEmpty = !entries.length;
  emptyEl.hidden = !isEmpty;
  listEl.hidden = isEmpty;
  countEl.textContent = entries.length;
  shareButton.disabled = isEmpty;
  exportButton.disabled = isEmpty;
  clearItem.disabled = isEmpty;

  markActive(activeHex);
  onChange();
}

export function markActive(hex) {
  activeHex = hex;
  for (const [rowHex, row] of rows) {
    const swatch = row.querySelector(".stash-swatch");
    row.classList.toggle("is-active", rowHex === hex);
    if (rowHex === hex) swatch.setAttribute("aria-current", "true");
    else swatch.removeAttribute("aria-current");
  }
}

function createRow(hex) {
  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  const value = formatHex(hex);
  const swatch = row.querySelector(".stash-swatch");
  const nameInput = row.querySelector(".stash-name");
  const copyButton = row.querySelector(".copy-button");
  const deleteButton = row.querySelector(".delete-button");
  const handle = row.querySelector(".drag-handle");

  row.dataset.hex = hex;
  row.addEventListener("animationend", () => row.classList.remove("is-new"));

  swatch.style.backgroundColor = value;
  swatch.setAttribute("aria-label", `Use ${value}`);
  swatch.title = `Use ${value}`;
  swatch.addEventListener("click", () => onUse(hex));

  row.querySelector(".stash-hex").textContent = value;

  nameInput.setAttribute("aria-label", `Name for ${value}`);
  nameInput.addEventListener("change", () => {
    nameInput.value = nameInput.value.trim();
    rename(hex, nameInput.value);
  });
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "Escape") nameInput.blur();
  });

  copyButton.setAttribute("aria-label", `Copy ${value}`);
  copyButton.addEventListener("click", () => copyText(value));
  deleteButton.setAttribute("aria-label", `Delete ${value}`);
  deleteButton.addEventListener("click", () => remove(hex));

  handle.setAttribute("aria-label", `Move ${value}. Use the up and down arrow keys.`);
  handle.addEventListener("pointerdown", (event) => startDrag(event, row));
  handle.addEventListener("keydown", (event) => {
    const step = { ArrowUp: "previousElementSibling", ArrowDown: "nextElementSibling" }[event.key];
    if (!step) return;
    event.preventDefault();
    const neighbor = row[step];
    if (!neighbor) return;
    swapPast(row, neighbor);
    commitOrder();
    const position = [...listEl.children].indexOf(row) + 1;
    announce(`${value} moved to position ${position} of ${entries.length}`);
  });

  return row;
}

// ── Reordering ───────────────────────────────────

// Moves the neighbor around the row instead of the row itself. A node that leaves
// the document loses focus and, on touch, its pointer events.
function swapPast(row, neighbor) {
  if (neighbor === row.nextElementSibling) row.before(neighbor);
  else row.after(neighbor);
  row.scrollIntoView({ block: "nearest" });
}

function commitOrder() {
  const byHex = new Map(entries.map((entry) => [entry.hex, entry]));
  entries = [...listEl.children].map((row) => byHex.get(row.dataset.hex)).filter(Boolean);
  rows = new Map(entries.map((entry) => [entry.hex, rows.get(entry.hex)]));
  persist();
  onChange();
}

// Pointer events rather than HTML5 drag and drop, which never fires on touch.
function startDrag(event, row) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.currentTarget.focus();
  row.classList.add("is-dragging");
  let moved = false;

  const middle = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };

  const onMove = ({ clientY }) => {
    let neighbor;
    while ((neighbor = row.nextElementSibling) && clientY > middle(neighbor)) {
      swapPast(row, neighbor);
      moved = true;
    }
    while ((neighbor = row.previousElementSibling) && clientY < middle(neighbor)) {
      swapPast(row, neighbor);
      moved = true;
    }
  };

  const onEnd = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
    row.classList.remove("is-dragging");
    if (moved) commitOrder();
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onEnd);
  window.addEventListener("pointercancel", onEnd);
}

// ── Sharing and files ────────────────────────────

function share() {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = encodePalette(entries);
  copyText(url.toString(), `Copied a link to ${plural(entries.length)}`);
}

// Imports a palette from the URL hash. Returns its first color, or null.
export function importFromHash() {
  const incoming = decodePalette(window.location.hash);
  if (!incoming.length) return null;
  // Clear the hash, so a reload does not import the palette again.
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  addColors(incoming, (n) => `Added ${plural(n)} from the link`);
  return normalizeHex(incoming[0].hex);
}

export async function importFile(file) {
  let incoming;
  try {
    incoming = parsePaletteFile(await file.text());
  } catch {
    notify("That file isn't a Color Stash export", "error");
    return;
  }
  if (incoming.length) addColors(incoming, (n) => `Imported ${plural(n)}`);
  else notify("No colors in that file", "error");
}

function downloadFile() {
  const url = URL.createObjectURL(new Blob([toPaletteFile(entries)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "color-stash.json";
  link.click();
  // Revoking in the same tick can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(`Exported ${plural(entries.length)}`, "success");
}
