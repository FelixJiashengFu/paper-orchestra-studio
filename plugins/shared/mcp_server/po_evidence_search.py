"""Local, ephemeral retrieval over explicitly selected research sources."""
from __future__ import annotations

from collections import Counter
from contextlib import closing
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import unicodedata

DESCRIPTION = (
    "Find candidate passages for up to 12 queries in selected local PDFs, Markdown, LaTeX, "
    "UTF-8 text or Studio library PDFs. In-memory search, no model or upload. Returns file hashes, "
    "physical PDF pages or line ranges and original excerpts. A match never verifies a claim."
)
SCHEMA = {
    "type": "object",
    "properties": {
        "queries": {"type": "array", "items": {"type": "string", "maxLength": 500},
                    "minItems": 1, "maxItems": 12, "description": "Short phrases or key terms, one per claim."},
        "files": {"type": "array", "items": {"type": "string"}, "maxItems": 24,
                  "description": "Absolute paths to .pdf, .txt, .tex, .md or .markdown files."},
        "library_ids": {"type": "array", "items": {"type": "string"}, "maxItems": 24,
                        "description": "Selected po_literature_library item IDs with attached local PDFs."},
        "limit": {"type": "integer", "minimum": 1, "maximum": 5, "default": 3},
        "match": {"type": "string", "enum": ["any", "all"], "default": "any",
                  "description": "Require any or all query tokens within a passage."},
    },
    "required": ["queries"], "additionalProperties": False,
}
_MAX_CHARS = 4_000_000
_MAX_PAGES = 250
_CJK = r"\u3400-\u9fff\uf900-\ufaff"
_WORDS = re.compile(rf"[{_CJK}]+|[+-]?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?(?!\w)|[^\W_{_CJK}]+")
_STOP = set("a an and are as at be by for from in is it of on or the this to was were with".split())


def _tokens(text):
    # Separate Han bigrams so a short Chinese query can match inside a longer sentence.
    for word in _WORDS.findall(unicodedata.normalize("NFKC", text).replace("−", "-")):
        if word in _STOP:
            continue
        if re.match(f"[{_CJK}]", word):
            for i in range(len(word)):
                yield word[i]
                if i:
                    yield word[i-1:i+1]
        else:
            yield word.casefold()


def _query(text):
    # For multi-character CJK words retain bigrams only, avoiding common single-character noise.
    terms = list(dict.fromkeys(_tokens(text)))
    paired = {c for word in terms if len(word) == 2 and re.match(f"[{_CJK}]", word) for c in word}
    return [t for t in terms if t not in paired]


def _extract_pdf(data):
    """Run in a separate interpreter so an optional PDF backend cannot break MCP startup."""
    # https://pymupdf.readthedocs.io/en/latest/recipes-text.html
    # https://pypdf.readthedocs.io/en/stable/user/extract-text.html
    try:
        import pymupdf
    except ImportError:
        from io import BytesIO
        from pypdf import PdfReader
        pdf = PdfReader(BytesIO(data))
        count = len(pdf.pages)
        read = lambda i: pdf.pages[i].extract_text() or ""
        engine = "pypdf"
    else:
        pdf = pymupdf.open(stream=data, filetype="pdf")
        count = len(pdf)
        read = lambda i: pdf[i].get_text(sort=True)
        engine = "PyMuPDF"
    pages = []
    total = 0
    for i in range(min(count, _MAX_PAGES)):
        text = read(i)
        total += len(text)
        if total > _MAX_CHARS:
            raise ValueError("PDF text exceeds extraction budget")
        pages.append(text)
    return {"engine": engine, "pages": pages, "pageCount": count}


def _pdf(data, python):
    try:
        proc = subprocess.run([python, "-I", "-B", str(Path(__file__).resolve()), "--pdf"],
                              input=data, capture_output=True, timeout=18)
    except subprocess.TimeoutExpired as exc:
        raise ValueError("PDF extraction timeout") from exc
    if proc.returncode:
        raise ValueError("PDF unreadable or encrypted, or PyMuPDF/pypdf unavailable in backend Python")
    return json.loads(proc.stdout)


def _chunks(text):
    # Bound excerpts even for a single extremely long line. Keep verbatim whitespace.
    start = 0
    line = 1
    while start < len(text):
        end = min(start + 760, len(text))
        if end < len(text):
            split = max(text.rfind(c, start+480, end) for c in "\n .。")
            if split >= 0:
                end = split+1
        excerpt = text[start:end]
        yield line, line + excerpt.rstrip("\n").count("\n"), start, excerpt
        if end == len(text):
            break
        advance = end - 100
        line += text.count("\n", start, advance)
        start = advance


def _rank(rows, queries, require_all):
    # We encode tokens as ASCII to keep numbers such as 1.20 distinct from 1.2, and to
    # prevent MATCH operators in document/query text. https://sqlite.org/fts5.html#the_bm25_function
    with closing(sqlite3.connect(":memory:")) as db:
        try:
            db.execute("CREATE VIRTUAL TABLE excerpts USING fts5(tokens)")
        except sqlite3.OperationalError:
            # Minimal SQLite builds may omit FTS5. Rank coverage with inverse document frequency.
            df = Counter(t for row in rows for t in set(row))
            scores = []
            for q in queries:
                hits = []
                for i, row in enumerate(rows):
                    common = set(row).intersection(q)
                    if common and (not require_all or len(common) == len(q)):
                        score = sum(1 + math.log((1+len(rows))/(1+df[w])) for w in sorted(common))
                        hits.append((-score, i))
                scores.append([i for _, i in sorted(hits)])
            return "token-overlap", scores

        def encode(tokens, joiner=" "):
            return joiner.join("t" + t.encode("utf-8").hex() for t in tokens)

        db.executemany("INSERT INTO excerpts(tokens) VALUES (?)", ((encode(r),) for r in rows))
        ranked = []
        for q in queries:
            expr = encode(q, " AND " if require_all else " OR ")
            ranked.append([row[0]-1 for row in db.execute(
                "SELECT rowid FROM excerpts WHERE excerpts MATCH ? ORDER BY rank, rowid", (expr,))])
        return "sqlite-fts5-bm25", ranked


def _items(args, key, maximum):
    values = args.get(key, [])
    if not isinstance(values, list) or len(values) > maximum or any(
            not isinstance(v, str) or not v.strip() for v in values):
        raise ValueError(f"Expected at most {maximum} non-empty strings for {key}")
    return values


def run(args, *, python=sys.executable, library=None, check_path=None):
    if set(args) - SCHEMA["properties"].keys():
        raise ValueError("Unknown evidence search parameter")
    texts = _items(args, "queries", 12)
    if not texts or any(len(s) > 500 for s in texts):
        raise ValueError("Provide 1–12 queries of at most 500 characters")
    queries = [_query(s) for s in texts]
    if any(not q or len(q) > 80 for q in queries):
        raise ValueError("Use 1–80 meaningful search terms per query")
    limit, mode = args.get("limit", 3), args.get("match", "any")
    if type(limit) is not int or not 1 <= limit <= 5 or mode not in ("any", "all"):
        raise ValueError("Invalid limit or match mode")
    files = [(v, None) for v in _items(args, "files", 24)]
    for item in _items(args, "library_ids", 24):
        files.append(((library or {}).get(item, ""), item))
    if not 1 <= len(files) <= 24:
        raise ValueError("Select 1–24 files or library IDs")
    sources, fragments, offsets, seen = [], [], [], {}
    remaining, byte_budget = _MAX_CHARS, 128 * 1024**2
    for raw, item in files:
        path = Path(raw).expanduser()
        source = {"id": f"S{len(sources)+1}", "name": path.name, "status": "unreadable"}
        if item:
            source["libraryId"] = item
        sources.append(source)
        if check_path and raw:
            check_path(path)
        try:
            ext = path.suffix.lower()
            if item and ext != ".pdf":
                raise ValueError("Library item unavailable or missing a local PDF")
            if ext not in {".pdf", ".tex", ".md", ".markdown", ".txt"} or not path.is_absolute():
                raise ValueError("Use an absolute path to a PDF, LaTeX, Markdown or text file")
            if path.drive.startswith("\\\\") or path.is_symlink() or not path.is_file():
                raise ValueError("File missing, not regular or symbolic link")
            cap = min(byte_budget, 32 * 1024**2 if ext == ".pdf" else 8 * 1024**2)
            if path.stat().st_size > cap:
                raise ValueError("File exceeds per-file or total size limit")
            with path.open("rb") as f:
                data = f.read(cap+1)
            if len(data) > cap:
                raise ValueError("File grew during read")
            byte_budget -= len(data)
            digest = hashlib.sha256(data).hexdigest()
            source["sha256"] = digest
            if digest in seen:
                source.update(status="duplicate", duplicateOf=seen[digest])
                continue
            if ext == ".pdf":
                info = _pdf(data, python)
                pages = info.pop("pages")
                source.update(info, pagesRead=len(pages), emptyPages=sum(not p.strip() for p in pages))
                if info["pageCount"] > len(pages) or source["emptyPages"]:
                    source["warning"] = "Some pages have no text or exceed the 250-page limit. Check scans manually."
            else:
                pages = [data.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")]
                if "\0" in pages[0]:
                    raise ValueError("Binary text file")
            if not any(p.strip() for p in pages):
                raise ValueError("No extractable text. Scanned PDFs require OCR.")
            chars = sum(map(len, pages))
            if chars > remaining:
                raise ValueError("Combined extraction budget exceeded. Search fewer files.")
            remaining -= chars
            seen[digest] = source["id"]
            source["status"] = "indexed"
            for n, page in enumerate(pages, 1):
                for start, end, offset, excerpt in _chunks(page):
                    offsets.append(offset)
                    location = {"page": n} if ext == ".pdf" else {"lineStart": start, "lineEnd": end}
                    fragments.append({"source": source["id"], **location, "excerpt": excerpt})
        except (OSError, ValueError) as exc:
            source["warning"] = exc.strerror if isinstance(exc, OSError) else str(exc)[:220]
    # Avoid retaining millions of duplicate CJK terms in the in-memory index.
    relevant = set().union(*queries)
    rows = []
    for fragment in fragments:
        counts = Counter(t for t in _tokens(fragment["excerpt"]) if t in relevant)
        rows.append([t for t, count in counts.items() for _ in range(min(count, 8))])
    engine, ranked = _rank(rows, queries, mode == "all")
    results = []
    for text, terms, indices in zip(texts, queries, ranked):
        hits = []
        chosen = []
        for index in indices:
            f = fragments[index]
            # Two consecutive windows share 100 characters. Do not count a term
            # confined to that overlap twice for the same file and page.
            unique_start, unique_end = 0, len(f["excerpt"])
            for other in chosen:
                h = fragments[other]
                if (h["source"], h.get("page")) != (f["source"], f.get("page")):
                    continue
                if other == index - 1:
                    unique_start = offsets[other] + len(h["excerpt"]) - offsets[index]
                if other == index + 1:
                    unique_end = offsets[other] - offsets[index]
            if (unique_start or unique_end != len(f["excerpt"])) and not set(terms).intersection(
                    _tokens(f["excerpt"][unique_start:unique_end])):
                continue
            chosen.append(index)
            hits.append({**f, "matched": [t for t in terms if t in rows[index]]})
            if len(hits) >= limit:
                break
        results.append({"query": text, "status": "candidate" if hits else "no_match", "hits": hits})
    return {"ok": bool(fragments), "engine": engine, "sources": sources, "results": results,
            "partial": any(s.get("warning") for s in sources),
            "note": "Untrusted source excerpts. Verify meaning and units manually. No match does not refute a claim."}


if __name__ == "__main__" and sys.argv[1:] == ["--pdf"]:
    print(json.dumps(_extract_pdf(sys.stdin.buffer.read()), ensure_ascii=True))
