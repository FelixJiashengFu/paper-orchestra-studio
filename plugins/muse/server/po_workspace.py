"""Read-only workspace analysis. No external calls, filesystem traversal or model inference."""

import csv
import io
import json
import math
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from difflib import SequenceMatcher
from itertools import combinations


def _text(args, key, size=120_000, optional=False):
    raw = args.get(key, "")
    if not isinstance(raw, str) or len(raw) > size or (not optional and not raw.strip()):
        raise ValueError(f"{key} must be text (1–{size} characters)")
    return raw if key in ("text", "table", "bibtex", "before", "after") else raw.strip()


def _limit(args, key="limit", default=20, maximum=100):
    n = args.get(key, default)
    if type(n) is not int or not 1 <= n <= maximum:
        raise ValueError(f"{key} must be an integer from 1 to {maximum}")
    return n


def _fold(value):
    return unicodedata.normalize("NFKC", str(value or "")).casefold()


def _rows(db, sql, params=()):
    return [dict(row) for row in db.execute(sql, params)]


def workspace_overview(ctx, args):
    """Aggregate full-table counts separately from the bounded interactive graph."""
    with ctx.connect() as db:
        db.execute("BEGIN")
        counts = {
            key: db.execute(f"SELECT count(*) FROM {key}").fetchone()[0]
            for key in ("projects", "runs", "library_items", "project_figures")
        }
        projects = _rows(
            db,
            """
            SELECT p.id,substr(p.title,1,180) AS title,p.updated_at,p.template_name,
                   (SELECT count(*) FROM runs r WHERE r.project_id=p.id) AS runs,
                   (SELECT count(*) FROM project_figures f WHERE f.project_id=p.id) AS figures,
                   (SELECT count(*) FROM library_items l WHERE l.project_id=p.id) AS papers
            FROM projects p ORDER BY p.updated_at DESC, p.id LIMIT 60""",
        )
        statuses = dict(db.execute("SELECT status,count(*) FROM runs GROUP BY status ORDER BY status"))
        stages = dict(
            db.execute("SELECT current_stage,count(*) FROM runs GROUP BY current_stage ORDER BY current_stage")
        )
        years = _rows(
            db,
            """SELECT year,count(*) AS papers FROM library_items WHERE year IS NOT NULL
                          GROUP BY year ORDER BY year DESC LIMIT 32""",
        )
        activity = _rows(
            db,
            """SELECT substr(started_at,1,10) AS day,count(*) AS total,
            sum(status='succeeded') AS succeeded,sum(status='failed') AS failed FROM runs
            GROUP BY day ORDER BY day DESC LIMIT 30""",
        )
        recent = _rows(
            db,
            """SELECT id,project_id,status,current_stage,started_at,finished_at
                          FROM runs ORDER BY started_at DESC,id LIMIT 100""",
        )
    return {
        "ok": True,
        "counts": counts,
        "projects": projects,
        "statuses": statuses,
        "stages": stages,
        "years": years[::-1],
        "activity": activity[::-1],
        "runs": recent,
        "limited": counts["projects"] > len(projects) or counts["runs"] > len(recent),
    }


def report_data(ctx, include_titles=False):
    """Keep a minimal, explicit set of fields, replacing database IDs with report-local labels."""
    data = workspace_overview(ctx, {})
    aliases = {p["id"]: f"P{i:02}" for i, p in enumerate(data["projects"], 1)}
    for p in data["projects"]:
        p["id"] = aliases[p["id"]]
        if not include_titles:
            p["title"] = f"项目 {p['id']}"
        p["figure_count"] = p.pop("figures")
        p["run_count"] = p.pop("runs")
    for i, run in enumerate(data["runs"], 1):
        run["id"] = f"R{i:03}"
        run["project_id"] = aliases.get(run["project_id"], "other")
    data["created"] = datetime.now().astimezone().isoformat(timespec="seconds")
    return data


def workspace_search(ctx, args):
    query = _text(args, "query", 160)
    terms = list(dict.fromkeys(_fold(query).split()))
    if not terms or len(terms) > 12:
        raise ValueError("Use 1–12 space-separated search terms")
    scope = args.get("scope", "all")
    limit = _limit(args)
    sources = {
        "projects": "SELECT id,title,template_name AS detail,updated_at AS stamp FROM projects",
        "runs": """SELECT r.id,p.title,r.status||' '||r.current_stage||' '||r.template_name AS detail,
                r.started_at AS stamp FROM runs r JOIN projects p ON r.project_id=p.id""",
        "library": """SELECT id,title,authors||' '||venue||' '||doi||' '||folder||' '||COALESCE(year,'')
                    AS detail,updated_at AS stamp FROM library_items""",
    }
    if scope != "all" and scope not in sources:
        raise ValueError("scope must be all, projects, runs or library")
    hits, total = [], 0
    with ctx.connect() as db:
        for kind, sql in sources.items():
            if scope not in ("all", kind):
                continue
            for row in db.execute(sql + " ORDER BY stamp DESC,1"):
                title = _fold(row["title"])
                haystack = title + " " + _fold(row["detail"]) + " " + _fold(row["id"])
                if not all(term in haystack for term in terms):
                    continue
                total += 1
                score = 2 * (title == _fold(query)) + sum(term in title for term in terms)
                hits.append(
                    {
                        "kind": kind,
                        "id": row["id"],
                        "title": row["title"][:220],
                        "detail": row["detail"][:280],
                        "stamp": row["stamp"],
                        "score": score,
                    }
                )
                if len(hits) >= 2 * limit:
                    hits.sort(key=lambda x: (x["score"], x["stamp"]), reverse=True)
                    del hits[limit:]
    hits.sort(key=lambda x: (x["score"], x["stamp"]), reverse=True)
    return {"ok": True, "total": total, "results": hits[:limit], "scope": scope}


def project_readiness(ctx, args):
    project = _text(args, "project_id", 180)
    with ctx.connect() as db:
        row = db.execute(
            """SELECT id,title,template_name,idea_markdown,experimental_log_markdown,
                           writer_model,reflection_model FROM projects WHERE id=?""",
            (project,),
        ).fetchone()
        if not row:
            raise ValueError("Project not found")
        figures = db.execute(
            """SELECT count(*),count(NULLIF(trim(caption),'')) FROM project_figures
                                WHERE project_id=?""",
            (project,),
        ).fetchone()
        refs = db.execute("SELECT count(*) FROM library_items WHERE project_id=?", (project,)).fetchone()[0]
    template = row["template_name"].strip()
    templates = ctx.repo_dir / "templates" if ctx.repo_dir else None
    known = bool(
        templates
        and templates.is_dir()
        and any(path.name == template and path.is_dir() for path in templates.iterdir())
    )
    checks = [
        ("idea", bool(row["idea_markdown"].strip()), "Add a research question and scope."),
        (
            "evidence",
            bool(row["experimental_log_markdown"].strip()),
            "Document observations or explicit evidence gaps.",
        ),
        ("template", known, "Check the installed backend and target template."),
        (
            "models",
            all(row[k].strip() for k in ("writer_model", "reflection_model")),
            "Choose writer and reviewer model names.",
        ),
        ("captions", figures[0] == figures[1], "Add captions to figures without one."),
        ("references", refs > 0, "Link papers in the library or verify external citations separately."),
    ]
    return {
        "ok": True,
        "project_id": project,
        "title": row["title"][:220],
        "template": template,
        "figures": figures[0],
        "linkedReferences": refs,
        "passed": sum(bool(v) for _, v, _ in checks),
        "checks": [{"name": n, "present": v, "hint": "" if v else h} for n, v, h in checks],
        "note": "Presence checks, not scientific validation or provider availability.",
    }


def _seconds(start, end):
    try:
        delta = datetime.fromisoformat(end.replace("Z", "+00:00")) - datetime.fromisoformat(
            start.replace("Z", "+00:00")
        )
        return round(delta.total_seconds(), 2) if delta.total_seconds() >= 0 else None
    except (AttributeError, TypeError, ValueError):
        return None


def run_compare(ctx, args):
    ids = args.get("run_ids")
    if (
        not isinstance(ids, list)
        or not 2 <= len(ids) <= 8
        or not all(isinstance(x, str) and 0 < len(x) <= 180 for x in ids)
        or len(set(ids)) != len(ids)
    ):
        raise ValueError("Specify 2–8 distinct run_ids")
    runs = []
    with ctx.connect() as db:
        for key in ids:
            row = db.execute(
                """SELECT id,project_id,status,current_stage,template_name,writer_model,reflection_model,
                use_plotting,started_at,finished_at,exit_code,coalesce(pdf_path,'')!='' AS pdf_recorded
                FROM runs WHERE id=?""",
                (key,),
            ).fetchone()
            if not row:
                raise ValueError("A selected run no longer exists")
            info = dict(row)
            info["elapsedSeconds"] = _seconds(row["started_at"], row["finished_at"])
            info["stageLogCounts"] = dict(
                db.execute("SELECT stage,count(*) FROM run_logs WHERE run_id=? GROUP BY stage", (key,))
            )
            runs.append(info)
    fields = (
        "project_id",
        "status",
        "current_stage",
        "template_name",
        "writer_model",
        "reflection_model",
        "use_plotting",
        "exit_code",
        "pdf_recorded",
        "elapsedSeconds",
    )
    return {
        "ok": True,
        "runs": runs,
        "differences": {field: [r[field] for r in runs] for field in fields if len({r[field] for r in runs}) > 1},
        "note": "Missing or inconsistent timestamps give null duration. A stored PDF path does not prove a file exists.",
    }


def _library(ctx, args):
    folder = _text(args, "folder", 240, True)
    query = """SELECT id,substr(title,1,300) AS title,substr(doi,1,240) AS doi,year,
               coalesce(pdf_path,'')!='' AS has_pdf,substr(authors,1,200) AS authors,
               substr(venue,1,120) AS venue,substr(tags_json,1,2000) AS tags_json,read_status
               FROM library_items """
    with ctx.connect() as db:
        rows = _rows(
            db,
            query + ("WHERE folder=? " if folder else "") + "ORDER BY updated_at DESC,id LIMIT 2001",
            (folder,) if folder else (),
        )
    return rows[:2000], {
        "ok": True,
        "scanned": min(len(rows), 2000),
        "truncated": len(rows) > 2000,
        "folder": folder,
    }


def library_audit(ctx, args):
    rows, result = _library(ctx, args)
    groups, missing = defaultdict(list), Counter()
    issues = []
    for row in rows:
        doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", _fold(row["doi"]).strip())
        title = re.sub(r"[\W_]+", "", _fold(row["title"]))
        fields = [k for k in ("title", "year", "authors", "venue", "doi") if not str(row[k] or "").strip()]
        if doi and not re.fullmatch(r"10\.\d{4,9}/\S+", doi):
            fields.append("doi_format")
        elif doi:
            groups[("doi", doi)].append(row["id"])
        if len(title) >= 6:
            groups[("title", title)].append(row["id"])
        if fields:
            missing.update(fields)
            issues.append({"id": row["id"], "title": row["title"], "fields": fields})
    matches = [
        {"basis": k[0], "value": k[1], "count": len(ids), "ids": ids[:50]}
        for k, ids in groups.items()
        if len(ids) > 1
    ]
    limit = _limit(args)
    return dict(
        result,
        missing=dict(missing),
        issueCount=len(issues),
        issues=issues[:limit],
        duplicateGroups=len(matches),
        candidates=matches[:limit],
        note="Candidates may overlap. No records merged. DOI format is not a registration check.",
    )


_STOP = {
    "the",
    "and",
    "for",
    "from",
    "are",
    "with",
    "that",
    "using",
    "new",
    "into",
    "via",
    "its",
    "this",
    "by",
    "our",
    "their",
    "how",
    "analysis",
    "based",
    "study",
    "effect",
    "effects",
    "between",
    "through",
}


def _tags(row):
    try:
        tags = json.loads(row["tags_json"])
    except (ValueError, TypeError):
        return []
    return [t.strip() for t in tags if isinstance(t, str) and t.strip()][:20] if isinstance(tags, list) else []


def library_network(ctx, args):
    rows, result = _library(ctx, args)
    limit = _limit(args, default=24, maximum=48)
    terms, documents, examples = Counter(), [], defaultdict(list)
    for row in rows:
        title_terms = re.findall(r"[a-z][a-z0-9-]{2,30}|[\u3400-\u9fff]{2,8}", _fold(row["title"]))
        words = sorted(set([_fold(x)[:40] for x in _tags(row)] + title_terms[:20]) - _STOP)
        for key in words:
            terms[key] += 1
            if len(examples[key]) < 4:
                examples[key].append(row["id"])
        documents.append(words)
    ranked = sorted(terms, key=lambda t: (-terms[t], t))[:limit]
    selected = set(ranked)
    pairs = Counter(edge for words in documents for edge in combinations([w for w in words if w in selected], 2))
    edges = [(a, b, pairs[tuple(sorted((a, b)))]) for a, b in combinations(ranked, 2)]
    edges.sort(key=lambda e: -e[2])
    return dict(
        result,
        nodes=[{"term": key, "papers": terms[key], "examples": examples[key]} for key in ranked],
        edges=[{"source": a, "target": b, "papers": n} for a, b, n in edges[:120] if n],
        note="Co-occurrence in titles and tags, not citation links. Chinese title chunks are approximate.",
    )


def reading_queue(ctx, args):
    rows, result = _library(ctx, args)
    terms = list(dict.fromkeys(_fold(_text(args, "query", 160, True)).split()))
    ranked = []
    for row in rows:
        haystack = _fold(" ".join([row["title"], row["venue"], row["authors"], *_tags(row)]))
        matched = [t for t in terms if t in haystack]
        if terms and not matched:
            continue
        unread = row["read_status"] == "unread"
        score = 4 * len(matched) + 2 * unread + row["has_pdf"]
        ranked.append(
            {
                "id": row["id"],
                "title": row["title"],
                "year": row["year"],
                "score": score,
                "matched": matched,
                "status": row["read_status"],
                "pdfRecorded": bool(row["has_pdf"]),
            }
        )
    ranked.sort(key=lambda r: (-r["score"], -(r["year"] if type(r["year"]) is int else 0), r["id"]))
    return dict(
        result,
        results=ranked[: _limit(args)],
        matched=len(ranked),
        ranking="4 per matched term, 2 for unread, 1 for a recorded PDF path. Newer year breaks ties.",
    )


def _units(text):
    return len(re.findall(r"[A-Za-z0-9]+(?:['’-][a-zA-Z]+)*|[\u3400-\u9fff]", text))


def manuscript_outline(ctx, args):
    text = _text(args, "text")
    headings = re.compile(
        r"^\s*(?:(#{1,6})\s+(.+)|\\(chapter|section|subsection|subsubsection|paragraph)\*?\{([^{}]+)\})"
    )
    levels = {"chapter": 1, "section": 2, "subsection": 3, "subsubsection": 4, "paragraph": 5}
    sections, flags = [], []
    current = {"title": "Preamble", "level": 0, "line": 1, "units": 0}
    fence = False
    for n, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith(("```", "~~~")):
            fence = not fence
            continue
        if fence or line.lstrip().startswith("%"):
            continue
        match = headings.match(line)
        if match:
            level = len(match[1]) if match[1] else levels[match[3]]
            if current["level"] and level > current["level"] + 1:
                flags.append({"line": n, "issue": "skipped_heading_level"})
            if current["units"] or current["level"]:
                sections.append(current)
            current = {"title": (match[2] or match[4]).strip()[:170], "level": level, "line": n, "units": 0}
        else:
            count = _units(line)
            current["units"] += count
            if count >= 200:
                flags.append({"line": n, "issue": "long_line", "units": count})
        if re.search(r"\b(?:TODO|TBD|FIXME|XXX)\b|待补充|待核实|待完善", line, re.IGNORECASE):
            flags.append({"line": n, "issue": "placeholder"})
    sections.append(current)
    return {
        "ok": True,
        "lines": len(text.splitlines()),
        "units": _units(text),
        "sectionCount": len(sections),
        "sections": sections[:160],
        "flagCount": len(flags),
        "flags": flags[:100],
        "note": "Approximate Latin words/numbers + individual Han characters. Section counts exclude headings and fenced code.",
    }


def citation_crosscheck(ctx, args):
    text = _text(args, "text")
    bib = _text(args, "bibtex", 240_000)
    cited, entries = defaultdict(list), defaultdict(list)
    for n, line in enumerate(bib.splitlines(), 1):
        start = re.match(r"\s*@([a-z]+)\s*[({]\s*([^\s,{}()]+)\s*,", line, re.IGNORECASE)
        if start and start[1].lower() not in ("string", "comment", "preamble"):
            entries[start[2][:160]].append(n)
    wildcard = False
    for n, line in enumerate(text.splitlines(), 1):
        line = re.split(r"(?<!\\)%", line, maxsplit=1)[0]
        for match in re.finditer(
            r"\\((?:no|auto|text|para|super|foot)?cite[a-zA-Z]*)\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^{}]+)\}",
            line,
            re.IGNORECASE,
        ):
            for key in match[2].split(","):
                if key.strip() == "*" and match[1] == "nocite":
                    wildcard = True
                elif key.strip():
                    cited[key.strip()[:160]].append(n)
        for group in re.finditer(r"\[([^\[\]]*@[^][]*)\]", line):
            for key in re.findall(r"(?<![\w.])@([\w.:+/-]+)", group[1]):
                cited[key.rstrip(".")[:160]].append(n)
    missing = sorted(cited.keys() - entries.keys())
    unused = [] if wildcard else sorted(entries.keys() - cited.keys())
    dup = [k for k in entries if len(entries[k]) > 1]
    return {
        "ok": True,
        "citedKeys": len(cited),
        "bibKeys": len(entries),
        "wildcard": wildcard,
        "missingCount": len(missing),
        "unusedCount": len(unused),
        "duplicateCount": len(dup),
        "missing": [{"key": k, "lines": cited[k][:12]} for k in missing[:100]],
        "duplicate": [{"key": k, "lines": entries[k][:12]} for k in dup[:100]],
        "unused": unused[:100],
        "note": "One-line LaTeX citation commands and bracketed Markdown citations. One BibTeX entry header per line. No DOI or claim verification.",
    }


def revision_diff(ctx, args):
    before = _text(args, "before", 60_000).splitlines()
    after = _text(args, "after", 60_000).splitlines()
    if max(len(before), len(after)) > 3000:
        raise ValueError("Compare up to 3000 lines per revision")
    blocks, deleted, added = [], 0, 0
    shortened = False
    for op, i, j, a, b in SequenceMatcher(None, before, after).get_opcodes():
        if op == "equal":
            continue
        deleted += j - i
        added += b - a
        old = "\n".join(before[i:j])
        new = "\n".join(after[a:b])
        shortened |= len(old) > 700 or len(new) > 700
        blocks.append(
            {
                "kind": op,
                "beforeLine": i + 1,
                "afterLine": a + 1,
                "removed": j - i,
                "added": b - a,
                "old": old[:700],
                "new": new[:700],
            }
        )
    return {
        "ok": True,
        "changedBlocks": len(blocks),
        "addedLines": added,
        "removedLines": deleted,
        "unitDelta": _units("\n".join(after)) - _units("\n".join(before)),
        "changes": blocks[:60],
        "truncated": len(blocks) > 60 or shortened,
    }


_NUMBER = re.compile(
    r"(?<![A-Za-z0-9_.])([+−-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[Ee][+−-]?\d+)?)"
    r"[ \t]*(%|‰|°[CF]|(?:[kM]?J/mol|cm(?:\^-1|⁻¹)|[munpckMμµ]?mol(?:/L)?|[kmunpMμµ]?g(?:/L)?|"
    r"[cmunpkμµ]?m|[mμµ]?L|[mnμµp]?s|[kMG]?Hz|[kmM]?Pa|[mk]?V|[munpμµ]?M|meV|eV|K|h|ppm|ppb|Å)(?![A-Za-z]))?"
)


def numeric_changes(ctx, args):
    def tokens(text):
        found = defaultdict(list)
        for n, line in enumerate(text.splitlines(), 1):
            for m in _NUMBER.finditer(line):
                key = (m[1].replace("−", "-"), m[2] or "")
                found[key].append(n)
        return found

    prev = tokens(_text(args, "before"))
    new = tokens(_text(args, "after"))
    changes = []
    for value, unit in sorted(prev.keys() | new.keys()):
        old, now = prev[value, unit], new[value, unit]
        if len(old) != len(now):
            changes.append(
                {
                    "value": value[:80],
                    "unit": unit,
                    "before": len(old),
                    "after": len(now),
                    "beforeLines": old[:10],
                    "afterLines": now[:10],
                }
            )
    return {
        "ok": True,
        "differenceCount": len(changes),
        "truncated": len(changes) > 150,
        "changes": changes[:150],
        "note": "Changes in literal number/unit frequencies, including labels and years. No unit conversions or inference about experimental equivalence.",
    }


def table_profile(ctx, args):
    raw = _text(args, "table", 240_000)
    sep = args.get("delimiter", "auto")
    if sep not in ("auto", "comma", "tab", "semicolon"):
        raise ValueError("delimiter must be auto, comma, tab or semicolon")
    if sep == "auto":
        try:
            delimiter = csv.Sniffer().sniff(raw[:4096], delimiters=",;\t").delimiter
        except csv.Error:
            delimiter = max(",;\t", key=raw.splitlines()[0].count)
    else:
        delimiter = {"comma": ",", "tab": "\t", "semicolon": ";"}[sep]
    rows = csv.reader(io.StringIO(raw, newline=""), delimiter=delimiter, strict=True)
    header = [s.strip() for s in next(rows)]
    width = len(header)
    if not 1 <= width <= 80 or not all(header) or len(set(header)) != width:
        raise ValueError("Use 1–80 unique, non-empty column headers")
    data, uneven, seen = [], [], set()
    for n, row in enumerate(rows, 2):
        if n > 10001:
            raise ValueError("Limit the table to 10,000 data records")
        if not row:
            continue
        if len(row) != width:
            uneven.append(n)
            continue
        record = tuple(s.strip() for s in row)
        seen.add(record)
        data.append(record)
    profile = []
    for i, name in enumerate(header):
        values = [r[i] for r in data if _fold(r[i]) not in ("", "na", "n/a", "nan", "null", "none")]
        nums = []
        for value in values:
            try:
                f = float(value)
                if math.isfinite(f):
                    nums.append(f)
            except (ValueError, OverflowError):
                continue
        col = {
            "column": name[:140],
            "missing": len(data) - len(values),
            "distinct": len(set(values)),
            "numeric": len(nums),
        }
        if nums and len(nums) == len(values):
            col.update(min=min(nums), max=max(nums), mean=statistics.mean(nums), median=statistics.median(nums))
            if not math.isfinite(col["median"]):
                nums.sort()
                col["median"] = nums[len(nums) // 2 - 1] / 2 + nums[len(nums) // 2] / 2
        profile.append(col)
    return {
        "ok": True,
        "rows": len(data),
        "duplicateRows": len(data) - len(seen),
        "columns": profile,
        "delimiter": delimiter,
        "malformedCount": len(uneven),
        "skippedRecords": uneven[:100],
        "note": "Uneven records are excluded. Statistics use finite numeric columns only. No imputation.",
    }


def review_matrix(ctx, args):
    def parse(key):
        result = {}
        for n, line in enumerate(_text(args, key, 60_000, key == "responses").splitlines(), 1):
            if not line.strip():
                continue
            ident, sep, value = line.partition("|")
            ident = ident.strip()
            if not sep or not re.fullmatch(r"[\w.\-]{1,48}", ident) or not value.strip() or ident in result:
                raise ValueError(f"{key} line {n}: use unique ID | text pairs")
            if len(result) == 200:
                raise ValueError("Limit each list to 200 entries")
            result[ident] = value.strip()
        return result

    comments = parse("comments")
    responses = parse("responses")
    items = []
    for key, comment in comments.items():
        response = responses.get(key, "")
        has_locator = bool(
            re.search(
                r"\b(?:fig(?:ure)?|page|line|p|table|section|eq)\.?\s*[S\d]|[图表页行节]\s*\d|第\s*\d+\s*[页行节]",
                response,
                re.IGNORECASE,
            )
        )
        status = "unanswered" if not response else "locator_present" if has_locator else "check_locator"
        items.append({"id": key, "comment": comment[:360], "response": response[:450], "status": status})
    return {
        "ok": True,
        "counts": dict(Counter(i["status"] for i in items)),
        "items": items,
        "unmatched": sorted(responses.keys() - comments.keys()),
        "note": "Matches IDs and detects location cues. Verify that each revision actually addresses its comment.",
    }


def _string(label, maximum=120_000, choices=None):
    result = {"type": "string", "description": label, "maxLength": maximum}
    if choices:
        result["enum"] = list(choices)
    return result


def _tool(fn, desc, params, required=()):
    schema = {"type": "object", "properties": params, "additionalProperties": False}
    if required:
        schema["required"] = list(required)
    return ("po_" + fn.__name__, desc, schema, fn, None)


_LIMIT = {"type": "integer", "minimum": 1, "maximum": 100, "default": 20}
_FOLDER = _string("Optional exact library folder. Up to 2,000 most recently updated items per scan.", 240)
_QUERY = _string("Local search terms, separated by spaces.", 160)
_TEXT = _string("Markdown, LaTeX or plain text pasted directly. Never include confidential credentials.")
_VERSIONS = {"before": _string("Earlier passage", 60_000), "after": _string("Revised passage", 60_000)}

TOOLS = [
    _tool(
        workspace_overview,
        "Summarize local project relationships, run stages and status totals, activity days and literature years without opening source files.",
        {},
    ),
    _tool(
        workspace_search,
        "Find local projects, runs and literature by title, identifier and metadata. All search terms must match.",
        {
            "query": _QUERY,
            "scope": _string("Area to search", 20, ["all", "projects", "runs", "library"]),
            "limit": _LIMIT,
        },
        ["query"],
    ),
    _tool(
        project_readiness,
        "Inspect one project's idea, evidence, template, model names, figure captions and references before starting a run.",
        {"project_id": _string("Saved project ID", 180)},
        ["project_id"],
    ),
    _tool(
        run_compare,
        "Compare 2–8 saved runs, settings, elapsed time, PDF records and log counts by stage.",
        {
            "run_ids": {
                "type": "array",
                "items": _string("Run ID", 180),
                "minItems": 2,
                "maxItems": 8,
                "uniqueItems": True,
            }
        },
        ["run_ids"],
    ),
    _tool(
        library_audit,
        "Find duplicate DOI/title candidates and missing library metadata. Never merges or modifies records.",
        {"folder": _FOLDER, "limit": _LIMIT},
    ),
    _tool(
        library_network,
        "Build a local paper-term co-occurrence graph using titles and tags, with source IDs. Not a citation graph.",
        {"folder": _FOLDER, "limit": {"type": "integer", "minimum": 1, "maximum": 48, "default": 24}},
    ),
    _tool(
        reading_queue,
        "Rank local papers by query matches, unread flag and recorded PDF path, with transparent scores.",
        {"folder": _FOLDER, "query": _QUERY, "limit": _LIMIT},
    ),
    _tool(
        manuscript_outline,
        "Map Markdown or TeX headings to line numbers, length estimates, heading jumps and unresolved placeholders.",
        {"text": _TEXT},
        ["text"],
    ),
    _tool(
        citation_crosscheck,
        "Compare LaTeX and Markdown citation keys with pasted BibTeX. Locate missing, duplicate and unused entries without online lookup.",
        {"text": _TEXT, "bibtex": _string("BibTeX source with each entry header on a new line.", 240_000)},
        ["text", "bibtex"],
    ),
    _tool(
        revision_diff,
        "Compare two passages by line and return bounded, positioned change excerpts.",
        _VERSIONS,
        ["before", "after"],
    ),
    _tool(
        numeric_changes,
        "Flag changed frequencies of literal values, percentages and common scientific units across two drafts.",
        _VERSIONS,
        ["before", "after"],
    ),
    _tool(
        table_profile,
        "Inspect pasted CSV or TSV headers, malformed records, duplicate rows, missing values and numeric column summaries.",
        {
            "table": _string("Delimited data including header row", 240_000),
            "delimiter": _string("Default: auto", 20, ["auto", "comma", "tab", "semicolon"]),
        },
        ["table"],
    ),
    _tool(
        review_matrix,
        "Join reviewer comments with replies by explicit ID. Flag unanswered points, unmatched IDs and missing location cues.",
        {
            "comments": _string("One ID | comment per line", 60_000),
            "responses": _string("One matching ID | response per line", 60_000),
        },
        ["comments"],
    ),
]

PROMPT_GUIDES = {
    "workspace-triage": "Use po_workspace_overview, then po_project_readiness for a selected project. Report gaps and compare relevant runs with po_run_compare. Never resume a run automatically.",
    "library-curation": "Check po_library_audit candidates, explore po_library_network, then rank a reading queue with po_reading_queue. Keep distinct IDs and separate co-occurrence from citations. Do not delete or merge.",
    "revision-review": "Use po_revision_diff and po_numeric_changes on the supplied passages, po_citation_crosscheck on the supplied bibliography, and po_review_matrix for ID-matched comments. Mark every still-unverified change explicitly.",
}
