// Only synchronous, local format plugins. No identifier resolvers or URL lookups.
// https://citation.js.org/api/0.8/tutorial-input_options.html
import { plugins, type CSL, type CSLName } from "@citation-js/core";
import "@citation-js/plugin-bibtex";
import "@citation-js/plugin-ris";
import type { LibraryItem, SaveLibraryItemInput } from "./types.ts";

type Reference = Pick<LibraryItem, "title" | "year" | "authors" | "venue" | "url" | "doi" | "bibtex" | "abstractText">;
type Identity = Pick<Reference, "title" | "year" | "doi" | "bibtex">;
export type ImportRow = { item: SaveLibraryItemInput; duplicate: string; key: string };
export type Preview = { rows: ImportRow[]; skipped: number[] };
export type ExportFormat = "csl-json" | "ris";
export type ExchangeRequest =
  | { action: "parse"; file: File; existing: Identity[] }
  | { action: "export"; items: Reference[]; format: ExportFormat };

function clean(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value).normalize("NFC").replace(/[\s\u0000-\u001f]+/g, " ").trim()
    : "";
}

function doiOf(value: unknown): string {
  return clean(value).replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, "").trim();
}

function publicLink(value: unknown) {
  try {
    const url = new URL(clean(value));
    return /^(https?):$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

function names(value: unknown): CSLName[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((name): CSLName[] => {
    const family = clean(name?.family);
    const literal = clean(name?.literal) || (!family && clean(name?.given));
    if (literal) return [{ literal }];
    if (!family) return [];
    return [{
      family, given: clean(name?.given) || undefined, suffix: clean(name?.suffix) || undefined,
      "non-dropping-particle": clean(name?.["non-dropping-particle"]) || undefined,
    }];
  });
}

function displayName(author: CSLName) {
  return author.literal || [author.given, author["non-dropping-particle"], author.family, author.suffix]
    .filter(Boolean).join(" ");
}

function parseFile(source: string, extension: string): CSL[] {
  if (extension === "json") {
    const value = JSON.parse(source);
    const rows = Array.isArray(value) ? value : [value];
    if (rows.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
      throw new Error("请选择 CSL-JSON 题录对象或数组。");
    }
    return rows;
  }
  if (!["bib", "bibtex", "ris"].includes(extension)) throw new Error("仅支持 .bib、.bibtex、.ris 或 .json 文件。");
  return plugins.input.chain(source, {
    forceType: extension === "ris" ? "@ris/file" : "@biblatex/text",
    maxChainLength: 10, strict: true, generateGraph: false, target: "@csl/list+object",
  });
}

function uniqueKey(raw: unknown, used: Set<string>, index: number) {
  const candidate = clean(raw);
  const key = /^[\w:./+-]{1,128}$/.test(candidate) ? candidate : `ref${index + 1}`;
  let out = key;
  for (let k = 2; used.has(out.toLowerCase()); ++k) out = `${key}_${k}`;
  used.add(out.toLowerCase());
  return out;
}

// Render a small, explicit field set. Preserve Unicode names and protect TeX
// delimiters, including in author names. Never carry file, note or preamble.
function bibtex(row: CSL, item: SaveLibraryItemInput, key: string, authors: CSLName[]) {
  const escape = (value: unknown) => clean(value).replace(/[\\{}%&#$_~^]/g, ch =>
    ch === "\\" ? "\\textbackslash{}" : ch === "~" ? "\\textasciitilde{}" :
      ch === "^" ? "\\textasciicircum{}" : "\\" + ch
  );
  const kind = row.type === "book" ? "book" : row.type === "chapter" ? "incollection"
    : row.type === "paper-conference" ? "inproceedings" : row.type === "article-journal" ? "article" : "misc";
  const byline = authors.map((name) => {
    if (name.literal) return `{${escape(name.literal)}}`;
    const family = [name["non-dropping-particle"], name.family].filter(Boolean).join(" ");
    return [family, name.suffix, name.given].filter(Boolean).map(escape).join(", ");
  });
  const fields: Record<string, string> = {
    title: `{${escape(item.title)}}`, author: byline.join(" and "), year: escape(item.year),
    [kind === "article" ? "journal" : "booktitle"]: escape(item.venue),
    volume: escape(row.volume), number: escape(row.issue), pages: escape(row.page).replace(/(\d)[–-](?=\d)/g, "$1--"),
    publisher: escape(row.publisher), isbn: escape(row.ISBN), issn: escape(row.ISSN),
    doi: item.doi.replace(/[{}\\^]/g, encodeURIComponent), url: item.url.replace(/[{}\\^]/g, encodeURIComponent),
  };
  return `@${kind}{${key},\n` + Object.entries(fields).filter(([, value]) => value)
    .map(([field, value]) => `  ${field} = {${value}}`).join(",\n") + "\n}";
}

function titleKey(row: Identity) {
  const title = clean(row.title).normalize("NFKC").toLowerCase().replace(/[\s\p{P}]+/gu, "");
  return title && row.year ? `${title}/${row.year}` : "";
}

function indexReferences() {
  const dois = new Set<string>();
  const titles = new Set<string>();
  const missingDoi = new Set<string>();
  return {
    add(row: Identity) {
      const doi = doiOf(row.doi).toLowerCase();
      const title = titleKey(row);
      if (doi) dois.add(doi);
      if (title) titles.add(title);
      if (title && !doi) missingDoi.add(title);
    },
    match(row: Identity) {
      const doi = doiOf(row.doi).toLowerCase();
      if (dois.has(doi)) return "DOI 相同";
      return (doi ? missingDoi : titles).has(titleKey(row)) ? "同题同年" : "";
    },
  };
}

export function previewReferences(text: string, extension: string, existing: Identity[]): Preview {
  const records = parseFile(text.trim(), extension);
  if (records.length === 0) throw new Error("没有找到题录，请检查文件格式。");
  if (records.length > 500) throw new Error("每批最多 500 条，请分批导入。");
  const library = indexReferences();
  const batch = indexReferences();
  const usedKeys = new Set<string>();
  for (const prior of existing) {
    library.add(prior);
    const key = prior.bibtex.match(/@\w+\s*[{(]\s*([^,\s]+)/)?.[1];
    if (key) usedKeys.add(key.toLowerCase());
  }
  const rows: ImportRow[] = [];
  const skipped: number[] = [];
  records.forEach((row, index) => {
    const title = clean(row.title);
    if (!title) {
      skipped.push(index + 1);
      return;
    }
    const year = clean(row.issued?.["date-parts"]?.[0]?.[0]);
    const authors = names(row.author);
    const key = uniqueKey(row["citation-key"] || row.id, usedKeys, index);
    const item: SaveLibraryItemInput = {
      title, authors: authors.map(displayName).join(", "), venue: clean(row["container-title"]),
      year: /^\d{4}$/.test(year) ? Number(year) : null, doi: doiOf(row.DOI), url: publicLink(row.URL),
      abstractText: clean(row.abstract), arxivId: "", pdfPath: "", aiNotes: "", keyClaims: [],
      tags: clean(row.keyword).split(/[,;]/).map(tag => tag.trim()).filter(Boolean),
      folder: "默认文献夹", readStatus: "unread", bibtex: "", gb7714: "",
    };
    item.bibtex = bibtex(row, item, key, authors);
    const identity = { ...item, year: item.year ?? null };
    const known = library.match(identity);
    const repeated = batch.match(identity);
    const duplicate = known ? `库内 · ${known}` : repeated ? `本批 · ${repeated}` : "";
    rows.push({ item, key, duplicate });
    batch.add(identity);
  });
  if (!rows.length) throw new Error("题录缺少标题，请检查文件是否为 BibTeX、RIS 或 CSL-JSON。");
  return { rows, skipped };
}

export function exportReferences(items: Reference[], format: ExportFormat): string {
  if (!items.length) throw new Error("筛选结果为空。");
  const keys = new Set<string>();
  const records = items.map((item, index): CSL => {
    let source: Partial<CSL> = {};
    if (item.bibtex) {
      try { source = parseFile(item.bibtex, "bib")[0] || {}; }
      catch { /* Older entries may only have a partial BibTeX block. */ }
    }
    const id = uniqueKey(source["citation-key"] || source.id, keys, index);
    const authors = names(source.author);
    const record: CSL = {
      id, type: source.type || "document", title: clean(item.title),
      author: authors.length ? authors : item.authors.split(/[,;]/).map(clean).filter(Boolean).map(literal => ({ literal })),
      issued: item.year ? { "date-parts": [[item.year]] } : undefined,
      DOI: doiOf(item.doi) || undefined, URL: publicLink(item.url) || undefined,
      "container-title": clean(item.venue) || undefined, abstract: clean(item.abstractText) || undefined,
      volume: source.volume, issue: source.issue, page: clean(source.page) || undefined, publisher: source.publisher,
      ISBN: source.ISBN, ISSN: source.ISSN,
    };
    // The RIS converter distinguishes absent keys from present undefined values.
    for (const key of Object.keys(record) as (keyof CSL)[]) {
      if (record[key] === undefined) delete record[key];
    }
    return record;
  });
  if (format === "csl-json") return JSON.stringify(records, null, 2);

  // The built-in text formatter wraps every 70 characters, including within
  // DOIs and URLs. Use its field mapping, keeping each value on one line.
  // https://github.com/citation-js/citation-js/blob/51a37ce/packages/plugin-ris/src/ris.js
  const entries = plugins.output.format("ris", records, { format: "object" });
  return entries.map(({ TY, ...fields }) => [
    `TY  - ${TY}`,
    ...Object.entries(fields).flatMap(([tag, values]) =>
      [values].flat().map(value => `${tag}  - ${clean(value)}`)),
    "ER  - ",
  ].join("\r\n")).join("\r\n\r\n");
}
