import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { confirmAction } from "../src/confirmAction.ts";
import { readForSwitch } from "../src/editorTransition.ts";
import { closeHandler, registerEditorGuard } from "../src/windowClose.ts";
import { dropDraft, keepDraft } from "../src/libraryDrafts.ts";

// tauri-plugin-dialog replaces window.confirm with an async function (init-iife.js).
const asked = [];
function dialog(answer) {
  asked.length = 0;
  globalThis.window = { confirm: (message) => { asked.push(message); return answer(); } };
}
afterEach(() => { delete globalThis.window; });

test("an async dialog that answers no stops the action", async () => {
  for (const [answer, expected] of [
    [async () => false, false], [async () => true, true],
    [() => false, false], [() => true, true], // a plain browser
    [async () => { throw new Error("dialog unavailable"); }, false],
    [() => { throw new Error("dialog unavailable"); }, false],
    [async () => undefined, false],
  ]) {
    dialog(answer);
    let deleted = 0;
    if (await confirmAction("删除？")) deleted++;
    assert.equal(deleted, expected ? 1 : 0, String(answer));
  }
});

test("a second click while the dialog is open neither stacks nor runs the action", async () => {
  let reply;
  dialog(() => new Promise((resolve) => { reply = resolve; }));
  const first = confirmAction("删除？");
  const second = await Promise.race([confirmAction("删除？"), new Promise((done) => setTimeout(done, 50, "still asking"))]);
  assert.equal(second, false);
  assert.equal(asked.length, 1);
  reply(true);
  assert.equal(await first, true);
  dialog(async () => true);
  assert.equal(await confirmAction("再问一次？"), true, "the next question is asked again");
});

function closing(patch = {}) {
  const log = [];
  const handler = closeHandler({
    dirty: () => false, save: async () => { log.push("save"); }, report: (message) => log.push(message),
    hasSettings: () => false, hasRun: () => false, disposed: () => false, destroy: async () => { log.push("destroy"); }, ...patch,
  });
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  return { log, handler, event };
}

test("closing with unsaved settings waits for the answer and keeps the window on no", async () => {
  let reply;
  dialog(() => new Promise((resolve) => { reply = resolve; }));
  const { log, handler, event } = closing({ hasSettings: () => true });
  const done = handler(event);
  assert.equal(event.prevented, true, "the close is prevented before anything is awaited");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(log, [], "nothing happens while the question is open");
  void handler(closing().event); // the close button again
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(asked.length, 1);
  reply(false);
  await done;
  assert.deepEqual(log, []);

  dialog(async () => true);
  const yes = closing({ hasSettings: () => true });
  await yes.handler(yes.event);
  assert.deepEqual(yes.log, ["destroy"]);
});

test("closing during a run asks first and says what happens to it", async () => {
  dialog(async () => false);
  const kept = closing({ hasRun: () => true });
  const done = kept.handler(kept.event);
  assert.equal(kept.event.prevented, true);
  await done;
  assert.deepEqual(kept.log, []);
  assert.match(asked[0], /已写入的文件会保留.*从断点继续/);

  dialog(async () => true);
  const quit = closing({ hasRun: () => true });
  await quit.handler(quit.event);
  assert.deepEqual(quit.log, ["destroy"]);
});

test("closing asks about library notes, and saves an edit made while the question is open", async () => {
  const item = { id: "l1", aiNotes: "", folder: "" };
  keepDraft(item, { notes: "typed", folder: "默认文献夹" });
  dialog(async () => false);
  const kept = closing();
  await kept.handler(kept.event);
  assert.equal(asked.length, 1);
  assert.deepEqual(kept.log, []);

  let dirty = false;
  dialog(async () => { dirty = true; return true; });
  const late = closing({ dirty: () => dirty, save: async () => { dirty = false; } });
  await late.handler(late.event);
  assert.equal(dirty, false);
  assert.deepEqual(late.log, ["destroy"]);
  dropDraft(item.id);

  // Nothing pending: Tauri closes the window itself.
  const clean = closing();
  await clean.handler(clean.event);
  assert.equal(clean.event.prevented, false);

  // The LaTeX editor requests the final close check after its own save.
  let editorClosed = 0;
  const off = registerEditorGuard({ hasUnsaved: () => true, closeWindowAfterSave: async (finish) => {
    if (await finish()) editorClosed++;
  } });
  const editor = closing();
  await editor.handler(editor.event);
  off();
  assert.equal(editorClosed, 1);
  assert.deepEqual(editor.log, ["destroy"]);
});

test("a run started while saving LaTeX is never stopped by an earlier close decision", async () => {
  let running = false;
  const off = registerEditorGuard({
    hasUnsaved: () => true,
    closeWindowAfterSave: async (finish) => { running = true; assert.equal(await finish(), false); },
  });
  const close = closing({ hasRun: () => running });
  try {
    await close.handler(close.event);
    assert.equal(close.event.prevented, true);
    assert.equal(close.log.length, 1);
    assert.match(close.log[0], /已保留窗口/);
    dialog(async () => false);
    await close.handler(close.event);
    assert.match(asked[0], /生成/);
    assert.ok(!close.log.includes("destroy"));
  } finally {
    off();
  }
});

test("no source file uses the dialog without awaiting it", () => {
  const root = new URL("../src/", import.meta.url);
  const bad = [];
  for (const name of readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    readFileSync(new URL(name, root), "utf8").split("\n").forEach((line, i) => {
      const code = line.replace(/^\s*(\/\/|\*|\/\*).*/, "");
      const direct = /\bconfirm\s*\(/.test(code) && !/confirmAction\.ts$/.test(name);
      const loose = /(?<!await )(?<!function )\bconfirmAction\s*\(/.test(code);
      if (direct || loose) bad.push(`${name}:${i + 1} ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, []);
});

test("switching files keeps edits typed during an outstanding read, even if autosave has finished", async () => {
  let edit = 0;
  const read = Promise.withResolvers();
  const switched = readForSwitch(async () => true, () => read.promise, () => edit);
  await new Promise((done) => setImmediate(done));
  edit++;
  read.resolve("second file");
  assert.deepEqual(await switched, { status: "edited" });
  const blocked = await readForSwitch(async () => false, () => assert.fail("must not read"), () => edit);
  assert.deepEqual(blocked, { status: "blocked" });
  const saved = await readForSwitch(async () => true, async () => "second file", () => edit);
  assert.deepEqual(saved, { status: "ready", file: "second file" });
});
