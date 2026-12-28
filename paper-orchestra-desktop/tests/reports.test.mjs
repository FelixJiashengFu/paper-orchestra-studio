import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { insertMath, maskMath } from "../src/reportMath.ts";
import { parsePipelineState, parseUsageReport } from "../src/runReports.ts";
import { artifactPaths, watchArtifact } from "../src/artifactReads.ts";
import { loadPages, pageAtOffset, parsePageNumber } from "../src/pdfNavigation.ts";
import { dropDraft, hasDraft, hasLibraryDrafts, keepDraft, readDraft } from "../src/libraryDrafts.ts";

const math = (md) => {
  const { masked, math } = maskMath(md);
  return { masked, tex: [...math.values()].map((m) => m.tex), html: insertMath(masked, math) };
};

test("formulas are found; prices, code and unclosed dollars are left alone", () => {
  assert.deepEqual(math("a $x+y$ b \\(z\\) c").tex, ["z", "x+y"]);
  assert.deepEqual(math("$a$").tex, ["a"]);
  assert.deepEqual(math("$$\\sum_i\nx_i$$ and \\[y\\]").tex, ["\\sum_i\nx_i", "y"]);
  for (const text of ["$100 and $200", "it costs $5$", "$ x $", "\\$x$", "`$x$`", "```\n$x$\n```", "$a\nb$"]) {
    assert.deepEqual(math(text), { masked: text, tex: [], html: text }, text);
  }
  assert.match(math("$x$").html, /class="katex"/);
});

test("the math pattern has no lookbehind, which macOS before 13.3 rejects", () => {
  const source = readFileSync(new URL("../src/reportMath.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\(\?<[!=]/);
});

test("TeX that KaTeX cannot take is shown as text, never as markup", () => {
  const deep = 30000;
  const { html } = math(`$${"{".repeat(deep)} <img src=x onerror=alert(1) ${"}".repeat(deep)}$`);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x/);
});

test("a formula inside an attribute cannot end it", () => {
  // What DOMPurify returns where the WebView does not escape "<" in attribute values.
  const { math: spans } = maskMath("$x$");
  const out = insertMath('<a title="PO_MATH_0_TOKEN <img src=x onerror=alert(1)>">PO_MATH_0_TOKEN</a>', spans);
  assert.ok(out.startsWith('<a title="x <img src=x onerror=alert(1)>"><span class="katex">'), out.slice(0, 80));
  const { math: quoted } = maskMath('$"onmouseover="alert(1)$');
  assert.equal(insertMath('<a title="PO_MATH_0_TOKEN">y</a>', quoted), '<a title="&quot;onmouseover=&quot;alert(1)">y</a>');
});

test("a pipeline state from another version is read as far as it goes", () => {
  assert.equal(parsePipelineState(""), null);
  assert.equal(parsePipelineState("null"), null);
  assert.equal(parsePipelineState('{"version":1}'), null);
  const state = parsePipelineState('{"version":1,"nodes":[{"id":"writing","status":"running"},null]}');
  assert.deepEqual(state.issues, []);
  assert.equal(state.nodes.length, 1);
  assert.deepEqual(state.nodes[0].depends_on, []);
  assert.equal(state.nodes[0].label, "writing");
});

test("a resume separates earlier calls from this attempt without double counting", () => {
  const totals = { calls: 3, errors: 1, input_tokens: 445, output_tokens: 74 };
  const previous_totals = { calls: 1, errors: 0, input_tokens: 420, output_tokens: 70 };
  const current_totals = { calls: 2, errors: 1, input_tokens: 25, output_tokens: 4 };
  const resume = { previous_totals, current_totals, history_incomplete: true };
  const read = (part) => parseUsageReport(JSON.stringify({ totals, resume: part }));
  assert.deepEqual(read(resume).totals, totals);
  assert.deepEqual(read(resume).resume, resume);
  assert.equal(read(undefined).resume, undefined);
  assert.equal(read({ ...resume, current_totals: null }).resume, undefined);
  assert.equal(read({ ...resume, previous_totals: totals }).resume, undefined);
  assert.equal(read({ ...resume, current_totals: { ...current_totals, errors: -1 } }).resume, undefined);
});

test("only the open artifact pane requests files, even for runs with many figures", () => {
  const summary = {
    hasUsageReport: true, hasOutline: true, hasCitationMap: true, hasPlottingResults: true, hasCitationAudit: true,
    hasContentWorklog: true, hasFormatWorklog: true, generatedFigurePaths: Array(24).fill("image.png"),
    latexFiles: ["main.tex", "chapter/results.tex"],
  };
  assert.deepEqual(artifactPaths("pdf", summary, "main.tex", true), {});
  assert.deepEqual(artifactPaths("usage", summary, "main.tex", false), { file: "usage_report.json" });
  assert.deepEqual(artifactPaths("refinement", summary, "", false), {
    file: "content_refinement_workdir/content_refinement_worklog.json",
    second: "content_refinement_workdir/format_refinement_worklog.json",
  });
  assert.equal(artifactPaths("latex", summary, "chapter/results.tex", false).file, "latex_writeup/chapter/results.tex");
  assert.equal(artifactPaths("latex", summary, "removed.tex", false).file, undefined);
  assert.equal(artifactPaths("usage", {}, "", true).file, "usage_report.json");
  assert.equal(artifactPaths("usage", {}, "", false).file, undefined);
});

test("late reads and errors do not replace a newer file after navigation", async () => {
  const seen = [];
  for (const fail of [false, true]) {
    const late = Promise.withResolvers();
    const cancel = watchArtifact(() => late.promise, (r) => seen.push(r), 10);
    cancel();
    if (fail) late.reject(new Error("old"));
    else late.resolve("old");
  }
  watchArtifact(async () => "", (r) => seen.push(r));
  watchArtifact(async () => { throw new Error("busy"); }, (r) => seen.push(r));
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(seen, [{ text: "" }, { error: "Error: busy" }]);
});

test("library notes stay with their item until they are saved", () => {
  const one = { id: "1", aiNotes: "old", folder: "A" };
  const two = { id: "2", aiNotes: "", folder: "" };
  keepDraft(one, { notes: "new", folder: "A" });
  assert.deepEqual(readDraft(two), { notes: "", folder: "默认文献夹" });
  assert.equal(readDraft(one).notes, "new");
  assert.ok(hasDraft("1") && !hasDraft("2"));

  const saving = readDraft(one);
  keepDraft(one, { notes: "typed during the save", folder: "A" });
  dropDraft("1", saving);
  assert.equal(readDraft(one).notes, "typed during the save");
  keepDraft(one, { notes: "old", folder: "A" }); // back to the saved text
  assert.equal(hasLibraryDrafts(), false);
});

test("page entry accepts Chinese full-width digits and rejects ambiguous or out-of-range numbers", () => {
  assert.equal(parsePageNumber(" ０１２ ", 18), 12);
  for (const value of ["0", "-1", "19", "", "3.5", "1e1", "0x10", "12页", "1 2", "1.0"]) {
    assert.equal(parsePageNumber(value, 18), null, value);
  }
});

test("a long document takes logarithmic page measurements and handles a gap or bottom margin", () => {
  let measurements = 0;
  const bottom = (i) => { measurements++; return (i + 1) * 100; };
  assert.equal(pageAtOffset(10_000, 911_201, bottom), 9112);
  assert.ok(measurements <= 14);
  assert.equal(pageAtOffset(2, 100, bottom), 0);
  assert.equal(pageAtOffset(2, 230, bottom), 1);
  assert.equal(pageAtOffset(0, 0, bottom), -1);
});

test("PDF page discovery stays bounded and a superseded compile stops enqueuing pages", async () => {
  let active = 0, peak = 0, started = 0;
  const read = async (page) => {
    started++;
    peak = Math.max(peak, ++active);
    await new Promise((done) => setImmediate(done));
    active--;
    return page;
  };
  assert.deepEqual(await loadPages(17, read, () => true), Array.from({length: 17}, (_, i) => i + 1));
  assert.equal(peak, 4);
  started = 0;
  let live = true;
  const pending = loadPages(1000, read, () => live);
  live = false;
  await pending;
  assert.equal(started, 4);
});
