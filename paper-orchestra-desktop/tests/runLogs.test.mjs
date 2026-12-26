import test from "node:test";
import assert from "node:assert/strict";
import { mergeLogPage } from "../src/runLogs.ts";

const row = (id, n = Math.abs(id)) => ({ id, runId: "r", stage: "writing", line: `line ${n}`, createdAt: `t${n}` });
const lines = (rows) => rows.map((r) => Number(r.line.slice(5)));
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("a stored page is followed by the live lines it does not have yet", () => {
  const page = range(1, 5).map((n) => row(n));
  const live = range(4, 8).map((n) => row(-n));
  assert.deepEqual(lines(mergeLogPage(page, live)), range(1, 8));
  assert.deepEqual(mergeLogPage([], live), live);
  assert.deepEqual(mergeLogPage(page, []), page);
});

test("going back to the newest page drops the older live lines instead of repeating them", () => {
  const live = range(1, 7000).map((n) => row(-n));
  const page = range(4990, 6989).map((n) => row(n));
  assert.deepEqual(lines(mergeLogPage(page, live)), range(4990, 7000));
});

test("repeated lines with the same time are counted, not merged", () => {
  const same = (id) => ({ ...row(id), line: "line 1", createdAt: "t1" });
  assert.equal(mergeLogPage([same(1), same(2)], [same(-1), same(-2), same(-3)]).length, 3);
});
