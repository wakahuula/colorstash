// Color Stash: shared interface helpers. Storage, messages, clipboard, menus and
// the swatch strip that the scale, the harmonies and the image palette all use.

import { formatHex, inkFor } from "./color.js";

const statusMessage = document.getElementById("statusMessage");
const toastContainer = document.getElementById("toastContainer");
const MAX_TOASTS = 3;

// ── Storage ──────────────────────────────────────
// localStorage can throw outright when it is blocked or full. Reads fall back to
// null, and writes report whether they landed.

export function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// ── Messages ─────────────────────────────────────

// For screen readers only. Use it when the change is already visible on screen.
export function announce(message) {
  statusMessage.textContent = message;
}

// A toast plus the matching announcement. `action` is { label, onClick }.
export function notify(message, tone = "", action = null) {
  announce(message);

  const toast = document.createElement("div");
  toast.className = `toast ${tone}`.trim();

  const text = document.createElement("span");
  text.textContent = message;
  // The live region above already says it. Only the button stays in the tree.
  text.setAttribute("aria-hidden", "true");
  toast.append(text);

  const timer = setTimeout(() => dismissToast(toast), action ? 8000 : 3000);

  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      clearTimeout(timer);
      dismissToast(toast);
      action.onClick();
    });
    toast.append(button);
  }

  toastContainer.append(toast);
  while (toastContainer.childElementCount > MAX_TOASTS) toastContainer.firstElementChild.remove();
  raiseToasts();
}

function dismissToast(toast) {
  // Toasts have no exit animation. Removing them at once also means an expiring
  // toast can never swallow a click meant for the control underneath.
  toast.remove();
}

// An open <dialog> sits in the browser's top layer, above any z-index. The toast
// container is a manual popover, so reopening it puts it on top of the dialog.
function raiseToasts() {
  if (typeof toastContainer.showPopover !== "function") return;
  const open = toastContainer.matches(":popover-open");
  if (open && !document.querySelector("dialog[open]")) return;
  if (open) toastContainer.hidePopover();
  toastContainer.showPopover();
}

// ── Clipboard ────────────────────────────────────

export async function copyText(value, message = `Copied ${value}`) {
  try {
    await navigator.clipboard.writeText(value);
    notify(message, "success");
    return true;
  } catch {
    notify("Couldn't copy", "error");
    return false;
  }
}

// ── Icons ────────────────────────────────────────

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

// ── Menus ────────────────────────────────────────
// The ARIA menu button pattern: arrows, Home and End move, Escape and Tab close.

export function setupMenu(button, menu, onSelect) {
  const items = () => [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];

  const close = (restoreFocus) => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (restoreFocus) button.focus();
  };

  const open = () => {
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    items()[0].focus();
  };

  button.addEventListener("click", () => (menu.hidden ? open() : close(true)));

  button.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" || !menu.hidden) return;
    event.preventDefault();
    open();
  });

  menu.addEventListener("click", (event) => {
    const item = event.target.closest('[role="menuitem"]');
    if (!item) return;
    close(true);
    onSelect(item.dataset.value);
  });

  menu.addEventListener("keydown", (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement);
    const targets = {
      ArrowDown: (index + 1) % list.length,
      ArrowUp: (index - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    };
    if (event.key in targets) {
      event.preventDefault();
      list[targets[event.key]].focus();
    } else if (event.key === "Escape") {
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target) && !button.contains(event.target)) close(false);
  });
}

// ── Swatch strip ─────────────────────────────────

// Fills `container` with one button per { hex, label, current }. Existing buttons
// are updated in place, so clicking a swatch keeps keyboard focus where it was.
export function renderStrip(container, swatches, onUse) {
  while (container.childElementCount > swatches.length) container.lastElementChild.remove();
  while (container.childElementCount < swatches.length) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "strip-swatch";
    const text = document.createElement("span");
    text.className = "strip-hex";
    button.append(text);
    container.append(button);
  }

  swatches.forEach(({ hex, label, current }, index) => {
    const button = container.children[index];
    const value = formatHex(hex);
    const name = label ? `${label}, ${value}` : value;
    button.style.setProperty("--swatch", value);
    button.style.setProperty("--swatch-ink", formatHex(inkFor(hex)));
    button.firstElementChild.textContent = hex;
    button.title = name;
    button.setAttribute("aria-label", `Use ${name}`);
    if (current) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
    button.onclick = () => onUse(hex);
  });
}
