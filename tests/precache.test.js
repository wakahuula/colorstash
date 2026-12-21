// The service worker installs all or nothing, so one wrong path would stop every
// future update. Module files must be on the list or the app breaks offline.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("sw.js", root), "utf8");
const listed = [...source.match(/PRECACHE_URLS = \[([\s\S]*?)\]/)[1].matchAll(/"(.+?)"/g)].map((m) => m[1]);

test("every precached file exists", () => {
  for (const url of listed) assert.ok(existsSync(new URL(url, root)), url);
});

test("every app file is precached", () => {
  for (const file of readdirSync(new URL("src/app/", root))) {
    assert.ok(listed.includes(`./src/app/${file}`), file);
  }
});
