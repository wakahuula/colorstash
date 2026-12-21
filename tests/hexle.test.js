import test from "node:test";
import assert from "node:assert/strict";

import {
  buildPuzzle, currentStreak, formatDate, nextStreak, puzzleNumber, shareText,
} from "../src/app/hexle-puzzle.js";

test("the puzzle of a day never changes", () => {
  // Read from the version before the module split. If this fails, players on two
  // versions of the app see different colors on the same day.
  assert.deepEqual(buildPuzzle("2026-12-21"), {
    target: "646DE1",
    choices: ["9A64E1", "313CD7", "64ABE1", "646DE1", "989DEB"],
  });
  assert.equal(puzzleNumber("2026-12-21"), 165);
  assert.equal(puzzleNumber("2026-07-10"), 1);
});

test("a year of puzzles has five distinct options including the answer", () => {
  for (let day = 0; day < 365; day++) {
    const date = formatDate(new Date(2026, 6, 10 + day));
    const { target, choices } = buildPuzzle(date);
    assert.equal(new Set(choices).size, 5, date);
    assert.ok(choices.includes(target), date);
  }
});

test("streaks count consecutive days and reset on a miss", () => {
  const run = { streak: 4, lastWonDate: "2026-12-31" };
  assert.equal(nextStreak(run, "2027-01-01", true), 5);
  assert.equal(nextStreak(run, "2026-12-31", true), 4, "the same day counts once");
  assert.equal(nextStreak(run, "2027-01-02", true), 1);
  assert.equal(nextStreak(run, "2027-01-01", false), 0);
  assert.equal(currentStreak(run, "2027-01-01"), 4);
  assert.equal(currentStreak(run, "2027-01-02"), 0);
  assert.equal(currentStreak({ streak: 0, lastWonDate: null }, "2027-01-02"), 0);
});

test("shareText does not give the color away", () => {
  const text = shareText({ date: "2026-12-21", picks: ["9A64E1", "646DE1"], won: true }, "646DE1");
  assert.match(text, /^Hexle #165 2\/3\n⬛🟩\n/u);
  assert.ok(!text.includes("646DE1"));
  assert.match(shareText({ date: "2026-12-21", picks: ["9A64E1"], won: false }, "646DE1"), /X\/3/);
});
