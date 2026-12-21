// Hexle: the daily color guess. Rules live in hexle-puzzle.js.

import { formatHex, inkFor, isValidHex, normalizeHex } from "./color.js";
import {
  MAX_WRONG, buildPuzzle, currentStreak, formatDate, nextStreak, puzzleNumber, shareText,
} from "./hexle-puzzle.js";
import { addColors } from "./stash.js";
import { copyText, readStorage, writeStorage } from "./ui.js";

const STORAGE_KEY = "hexleState";

const launchButton = document.getElementById("hexleButton");
const streakBadge = document.getElementById("hexleStreakBadge");
const modal = document.getElementById("hexleModal");
const numberEl = document.getElementById("hexleNumber");
const swatchEl = document.getElementById("hexleSwatch");
const messageEl = document.getElementById("hexleMessage");
const triesEl = document.getElementById("hexleTries");
const optionsEl = document.getElementById("hexleOptions");
const actionsEl = document.getElementById("hexleActions");
const shareButton = document.getElementById("hexleShareButton");
const streakEl = document.getElementById("hexleStreak");
const autoOpenInput = document.getElementById("hexleAutoOpen");

const isFirstVisit = readStorage(STORAGE_KEY) === null;
const state = loadState();
let puzzle = null;

const today = () => formatDate(new Date());
const wrongCount = () => state.picks.filter((pick) => pick !== puzzle.target).length;

// `quiet` is set when the visitor came for something else, such as a shared palette.
export function initHexle({ quiet }) {
  launchButton.addEventListener("click", open);
  document.getElementById("hexleCloseButton").addEventListener("click", () => modal.close());
  // Clicks on the backdrop land on the dialog element itself.
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
  shareButton.addEventListener("click", share);
  document.getElementById("hexleSaveButton").addEventListener("click", () => {
    addColors([{ hex: puzzle.target, name: `Hexle ${puzzleNumber(state.date)}` }]);
  });
  autoOpenInput.checked = state.autoOpen;
  autoOpenInput.addEventListener("change", () => {
    state.autoOpen = autoOpenInput.checked;
    persist();
  });

  startDay();
  renderLaunch();

  // Somebody's first visit belongs to the color tool, not to a dialog on top of it.
  if (quiet || isFirstVisit || !state.autoOpen || state.done || state.autoOpenedDate === today()) return;
  state.autoOpenedDate = today();
  persist();
  open();
}

// ── State ────────────────────────────────────────

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(readStorage(STORAGE_KEY));
  } catch {
    // Corrupt entry, start fresh.
  }
  const { date, picks, done, won, streak, maxStreak, lastWonDate, autoOpen, autoOpenedDate } = saved || {};
  const isDate = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value);
  return {
    date: isDate(date) ? date : null,
    picks: Array.isArray(picks) ? picks.filter(isValidHex).map(normalizeHex) : [],
    done: !!done,
    won: !!won,
    streak: Number.isFinite(streak) ? streak : 0,
    maxStreak: Number.isFinite(maxStreak) ? maxStreak : 0,
    lastWonDate: isDate(lastWonDate) ? lastWonDate : null,
    autoOpen: autoOpen !== false,
    autoOpenedDate: isDate(autoOpenedDate) ? autoOpenedDate : null,
  };
}

function persist() {
  writeStorage(STORAGE_KEY, JSON.stringify(state)); // on failure the game still works for this visit
}

function startDay() {
  const date = today();
  if (state.date !== date) {
    Object.assign(state, { date, picks: [], done: false, won: false });
    persist();
  }
  puzzle = buildPuzzle(date);
}

function pick(hex) {
  if (state.done || state.picks.includes(hex)) return;
  state.picks.push(hex);
  state.won = hex === puzzle.target;
  state.done = state.won || wrongCount() >= MAX_WRONG;

  if (state.done) {
    // Score against the puzzle's own day. The dialog may have been open past midnight.
    state.streak = nextStreak(state, state.date, state.won);
    if (state.won) state.lastWonDate = state.date;
    state.maxStreak = Math.max(state.maxStreak, state.streak);
  }

  persist();
  render();
  renderLaunch();
  focusNext();
}

// ── Rendering ────────────────────────────────────

function open() {
  if (modal.open) return;
  startDay();
  render();
  renderLaunch();
  modal.showModal();
  focusNext();
}

function focusNext() {
  (state.done ? shareButton : optionsEl.querySelector("button:not(:disabled)")).focus();
}

function render() {
  const left = MAX_WRONG - wrongCount();
  numberEl.textContent = `#${puzzleNumber(state.date)}`;
  swatchEl.style.backgroundColor = formatHex(puzzle.target);
  messageEl.textContent = message(left);

  triesEl.replaceChildren(...Array.from({ length: MAX_WRONG }, (_, i) => {
    const dot = document.createElement("span");
    dot.className = i < left ? "hexle-dot" : "hexle-dot is-spent";
    return dot;
  }));

  optionsEl.replaceChildren(...puzzle.choices.map(createOption));
  actionsEl.hidden = !state.done;

  const streak = currentStreak(state, today());
  streakEl.textContent = state.maxStreak ? `Streak ${streak}, best ${state.maxStreak}` : "";
}

function message(left) {
  if (state.won) {
    const guesses = state.picks.length;
    return `Correct in ${guesses} ${guesses === 1 ? "guess" : "guesses"}`;
  }
  if (state.done) return `It was ${formatHex(puzzle.target)}`;
  if (!state.picks.length) return "Which hex is this?";
  const last = formatHex(state.picks[state.picks.length - 1]);
  return `Not ${last}, ${left} left`;
}

function createOption(hex) {
  const button = document.createElement("button");
  const value = formatHex(hex);
  const isTarget = hex === puzzle.target;
  const picked = state.picks.includes(hex);
  button.type = "button";
  button.className = "hexle-option";
  button.textContent = value;
  button.disabled = state.done || picked;

  // A wrong pick shows its real color, so a miss teaches something.
  if (picked || state.done) {
    button.classList.add("is-revealed");
    button.style.setProperty("--swatch", value);
    button.style.setProperty("--swatch-ink", formatHex(inkFor(hex)));
    if (isTarget) button.append(tag("Answer"));
    else if (picked) button.append(tag("Wrong"));
  }
  button.addEventListener("click", () => pick(hex));
  return button;
}

function tag(text) {
  const el = document.createElement("span");
  el.className = "hexle-tag";
  el.textContent = text;
  return el;
}

function renderLaunch() {
  const streak = currentStreak(state, today());
  streakBadge.hidden = streak === 0;
  streakBadge.textContent = streak;
  streakBadge.title = `${streak} day streak`;
}

async function share() {
  const text = shareText(state, puzzle.target);
  // The system sheet on phones, the clipboard on desktop.
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error.name === "AbortError") return; // closed on purpose
    }
  }
  copyText(text, "Copied your result");
}
