import { test } from "node:test";
import assert from "node:assert/strict";
import { previewReferences, exportReferences } from "../src/referenceExchange.ts";

const bib = String.raw`@article{Example2020,
  author={Xie, Guang and Mall, Matt}, title={{H₂O} and Li \& Na},
  year={2020}, journal={Chemistry}, doi={https://doi.org/10.1234/Test_A},
  pages={12--13}, volume={5}, number={1}, abstract={Sample summary},
  file={/private/path.pdf}, note={Private remarks}
}
@book{Example2021, title={Book title}, year={2021}, publisher={Example Press}}`;

const ris = [
  "TY  - JOUR", "AU  - Zhang, San", "TI  - 测试水溶液", "PY  - 2021", "KW  - water", "KW  - aqueous",
  "DO  - 10.1234/sample", "UR  - https://example.org/sample", "ER  - ",
].join("\r\n");

const csl = (rows, existing = []) => previewReferences(JSON.stringify(rows), "json", existing);

test("BibTeX batches preserve cite keys, scientific names, author structure and core metadata", () => {
  const { rows } = previewReferences(bib, "bib", []);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].key, "Example2020");
  const { item } = rows[0];
  assert.equal(item.title, "H₂O and Li & Na");
  assert.equal(item.authors, "Guang Xie, Matt Mall");
  assert.equal(item.doi, "10.1234/Test_A");
  assert.equal(item.readStatus, "unread");
  assert.doesNotMatch(JSON.stringify(item), /private/i);
  assert.equal(item.pdfPath, "");
  assert.equal(item.aiNotes, "");
  assert.match(item.bibtex, /doi = \{10.1234\/Test_A\}/);
  const [paper, book] = JSON.parse(exportReferences(rows.map(r => r.item), "csl-json"));
  assert.equal(book.type, "book");
  assert.equal(book.publisher, "Example Press");
  assert.equal(paper.type, "article-journal");
  assert.deepEqual(paper.author[0], { given: "Guang", family: "Xie" });
  assert.equal(paper.volume, "5");
  assert.equal(paper.page, "12-13");
  assert.equal(paper.issue, "1");
  assert.equal(paper["container-title"], "Chemistry");
});

test("RIS import and export use real Citation.js plugins, including records without pages", () => {
  const { item } = previewReferences(ris, "ris", []).rows[0];
  assert.equal(item.title, "测试水溶液");
  assert.equal(item.authors, "San Zhang");
  assert.deepEqual(item.tags, ["water", "aqueous"]);
  assert.equal(item.year, 2021);
  const copied = previewReferences(exportReferences([item], "ris"), "ris", []).rows[0].item;
  for (const key of ["title", "authors", "doi", "year", "venue", "url"]) assert.equal(copied[key], item[key]);
});

test("long identifiers and URLs stay intact across RIS export and re-import", () => {
  const URL = "https://example.org/" + "a".repeat(110);
  const DOI = "10.1234/" + "b".repeat(108);
  const { item } = csl({ title: "Long identifiers", DOI, URL }).rows[0];
  const decoded = previewReferences(exportReferences([item], "ris"), "ris", []).rows[0].item;
  assert.equal(decoded.doi, DOI);
  assert.equal(decoded.url, URL);
});

test("CSL-JSON normalizes Unicode, permits missing years, and reports skipped titles", () => {
  const result = csl([{ title: "Cafe\u0301" }, { id: 2 }, { title: "无年份" }]);
  assert.deepEqual(result.skipped, [2]);
  assert.equal(result.rows[0].item.title, "Café");
  assert.equal(result.rows[0].item.year, null);
  assert.equal(result.rows[1].item.year, null);
  const output = exportReferences(result.rows.map(r => r.item), "ris");
  assert.doesNotMatch(output, /undefined|Unknown|^PY /m);
  assert.equal(previewReferences(output, "ris", []).rows.length, 2);
});

test("library and intra-batch duplicates are reviewable, while conflicting DOIs stay distinct", () => {
  const baseline = previewReferences(bib, "bib", []).rows.map(row => row.item);
  const sameYear = { issued: { "date-parts": [[2020]] } };
  const { rows } = csl([
    { title: "Corrected name", DOI: "doi:10.1234/test_a", id: "example2020" },
    { title: "H₂O and Li & Na", DOI: "10.1234/different", ...sameYear },
    { title: "Alternate", DOI: "https://dx.doi.org/10.1234/DIFFERENT" },
    { title: "H₂O and Li & Na.", ...sameYear },
    { title: "Title", ...sameYear },
    { title: "TITLE!", ...sameYear },
    { title: "Title" },
  ], baseline);
  assert.match(rows[0].duplicate, /库内.*DOI/);
  assert.equal(rows[0].key, "example2020_2");
  assert.equal(rows[1].duplicate, "");
  assert.match(rows[2].duplicate, /本批.*DOI/);
  assert.match(rows[3].duplicate, /库内.*同题同年/);
  assert.match(rows[5].duplicate, /本批.*同题同年/);
  assert.equal(rows[6].duplicate, "");
});

test("foreign IDs, file paths, private fields and active content never become local operations", () => {
  const { item, key } = csl({
    id: "arbitrary, key", title: "x \\input{file} & β", author: [{ literal: "A & B" }],
    URL: "file:///private/report", pdfPath: "hidden.pdf", note: "do not export",
    aiNotes: "private", "citation-key": "x}\\write",
  }).rows[0];
  assert.equal(key, "ref1");
  assert.equal(item.id, undefined);
  assert.equal(item.url, "");
  assert.equal(item.pdfPath, "");
  assert.doesNotMatch(item.bibtex, /\\input|\\write/);
  for (const format of ["ris", "csl-json"]) {
    const output = exportReferences([{ ...item, tags: ["private"], aiNotes: "private", pdfPath: "hidden.pdf" }], format);
    assert.doesNotMatch(output, /private|hidden.pdf|do not export/);
  }
});

test("empty, malformed, oversized or unrecognized data never creates placeholder records", () => {
  assert.throws(() => csl([]));
  assert.throws(() => csl([{}]));
  assert.throws(() => csl(["https://example.org/"]));
  assert.throws(() => csl(Array(501).fill({ title: "many" })), /500/);
  assert.throws(() => previewReferences("not JSON", "json", []));
  assert.throws(() => previewReferences("https://example.org/", "pdf", []));
  assert.throws(() => exportReferences([], "ris"));
});
