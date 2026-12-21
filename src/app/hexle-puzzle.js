// Hexle: the rules, without the interface.
//
// The puzzle is a pure function of the date, so everyone gets the same color
// without a server. Changing anything in buildPuzzle() changes the day's puzzle
// for whoever has the new version.

import { hslToHex } from "./color.js";

export const MAX_WRONG = 3;
const OPTIONS = 5;
const DAY = 86400000;
const EPOCH_UTC = Date.UTC(2026, 6, 10); // launch day, Hexle #1

// Dates are local calendar days as "YYYY-MM-DD". Arithmetic runs in UTC, where
// every day has 24 hours.
export function formatDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toUtc(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function puzzleNumber(dateStr) {
  return (toUtc(dateStr) - EPOCH_UTC) / DAY + 1;
}

export function isDayAfter(dateStr, previous) {
  return !!previous && toUtc(dateStr) - toUtc(previous) === DAY;
}

// The streak after finishing the puzzle of `dateStr`.
export function nextStreak({ streak, lastWonDate }, dateStr, won) {
  if (!won) return 0;
  if (lastWonDate === dateStr) return streak;
  return isDayAfter(dateStr, lastWonDate) ? streak + 1 : 1;
}

// The streak to show today. A missed day ends the run.
export function currentStreak({ streak, lastWonDate }, today) {
  return lastWonDate === today || isDayAfter(today, lastWonDate) ? streak : 0;
}

export function shareText({ date, picks, won }, target) {
  const score = won ? picks.length : "X";
  const squares = picks.map((pick) => (pick === target ? "🟩" : "⬛")).join("");
  return `Hexle #${puzzleNumber(date)} ${score}/${MAX_WRONG}\n${squares}\nhttps://colorstash.kosta.lol/`;
}

// FNV-1a string hash → 32-bit seed.
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32 PRNG, deterministic, so every device builds the same puzzle.
function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

// Target = a pleasant, guessable color; distractors = nearby hues/tones so it's a real read.
export function buildPuzzle(dateStr) {
  const rng = createRng(hashString(`hexle-${dateStr}`));
  const h = Math.floor(rng() * 360);
  const s = 0.45 + rng() * 0.4; // 0.45 to 0.85
  const l = 0.35 + rng() * 0.3; // 0.35 to 0.65
  const target = hslToHex(h, s, l);

  const choices = new Set([target]);
  const offsets = [
    [30, 0, 0], [-30, 0, 0], [0, 0, 0.12], [0, 0, -0.12],
    [18, -0.2, 0], [-18, 0.15, 0], [45, 0, 0.08], [-45, 0, -0.08],
    [12, 0, 0.16], [-12, 0, -0.16],
  ];
  for (let i = 0; i < offsets.length && choices.size < OPTIONS; i++) {
    const [dh, ds, dl] = offsets[i];
    choices.add(hslToHex(h + dh, clamp01(s + ds), clamp01(l + dl)));
  }
  while (choices.size < OPTIONS) {
    choices.add(hslToHex(Math.floor(rng() * 360), 0.4 + rng() * 0.45, 0.3 + rng() * 0.4));
  }

  // Seeded Fisher-Yates: option order is stable and identical for everyone.
  const arr = [...choices];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { target, choices: arr };
}
