"""Trace observed DOI-to-DOI edges. No manuscript, model or database access."""

from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import http.client
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request

DESCRIPTION = (
    "Find shared references and citing papers for 1–5 seed DOIs using OpenCitations Index v2. "
    "Compare locally with library_dois or a run's references_meta.json. Optional enrich=true sends "
    "seeds and shortlisted DOIs to OpenAlex for titles and retraction flags. Never imports papers. "
    "Optional out_path saves the full deduplicated DOI graph as new JSON."
)
SCHEMA = {
    "type": "object",
    "properties": {
        "dois": {"type": "array", "items": {"type": "string"}, "minItems": 1, "maxItems": 5,
                 "description": "Public seed DOIs to query at OpenCitations."},
        "direction": {"type": "string", "enum": ["references", "citations", "both"], "default": "both",
                      "description": "references = cited by seeds, citations = papers citing seeds."},
        "library_dois": {"type": "array", "items": {"type": "string"}, "maxItems": 10000,
                         "description": "Optional local DOI comparison set, never used to seed requests."},
        "run_dir": {"type": "string", "description": "Add local literature_agent_output/references_meta.json DOIs."},
        "limit": {"type": "integer", "minimum": 1, "maximum": 35, "default": 10,
                  "description": "Shortlist length. JSON file retains all observed DOI edges."},
        "enrich": {"type": "boolean", "default": False},
        "out_path": {"type": "string", "description": "New .json path. Existing files are never overwritten."},
    },
    "required": ["dois"],
    "additionalProperties": False,
}

# https://api.opencitations.net/index/v2 and https://help.openalex.org/api/filtering/
_INDEX = "https://api.opencitations.net/index/v2"
_WORKS = "https://api.openalex.org/works"
_MAX_BYTES = 4 * 1024 * 1024


def _doi(raw: object) -> str:
    if not isinstance(raw, str):
        return ""
    value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", raw.strip(), flags=re.I)
    value = unquote(value).lower()
    # Keep the common DOI repertoire. Exclude URL/query and batch-filter delimiters.
    if re.fullmatch(r"10\.[0-9]{4,9}/[-a-z0-9._;()/:]{1,240}", value) and not (
        {".", ".."} & set(value.split("/"))
    ):
        return value
    return ""


def _doi_list(args: dict, name: str) -> list[str]:
    values = args.get(name, [])
    spec = SCHEMA["properties"][name]
    if not isinstance(values, list) or not spec.get("minItems", 0) <= len(values) <= spec["maxItems"]:
        raise ValueError(f"Invalid list length or type for {name}")
    normalized = list(dict.fromkeys(_doi(v) for v in values))
    if "" in normalized:
        raise ValueError(f"Invalid or unsupported DOI in {name}. Supply public DOI strings only.")
    return normalized


def _comparison(args: dict) -> tuple[set[str], dict]:
    known = set(_doi_list(args, "library_dois"))
    skipped = 0
    if "run_dir" in args:
        root = Path(args["run_dir"]).expanduser().resolve()
        source = root / "literature_agent_output" / "references_meta.json"
        if source.resolve() != source or not source.is_file() or source.stat().st_size > _MAX_BYTES:
            raise ValueError("Expected a regular references_meta.json within run_dir, at most 4 MiB")
        refs = json.loads(source.read_text(encoding="utf-8"))
        if not isinstance(refs, dict):
            raise ValueError("Expected references_meta.json keyed by BibTeX key")
        for entry in refs.values():
            doi = _doi(entry.get("doi")) if isinstance(entry, dict) else ""
            if doi:
                known.add(doi)
            else:
                skipped += 1
    return known, {"provided": "run_dir" in args or "library_dois" in args,
                   "doiCount": len(known), "skippedLocalRecords": skipped}


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _fetch(url: str, authorization: str, deadline: float) -> tuple[object, str]:
    """Use fixed HTTPS destinations. Don't propagate headers, URLs or error bodies on failure."""
    left = deadline - time.monotonic()
    if left < 0.2:
        return None, "time_budget_exhausted"
    try:
        request = Request(url, headers={"Accept": "application/json", "User-Agent": "PaperOrchestra/1"})
        if authorization:
            request.add_unredirected_header("Authorization", authorization)
        with build_opener(_NoRedirect()).open(request, timeout=min(8, left)) as response:
            raw = response.read(_MAX_BYTES + 1)
        if len(raw) > _MAX_BYTES:
            return None, "response_too_large"
        return json.loads(raw.decode("utf-8")), ""
    except HTTPError as error:
        error.close()
        return None, f"http_{error.code}"
    except (ValueError, RecursionError):
        return None, "invalid_response"
    except (OSError, http.client.HTTPException):
        return None, "request_failed"


def _identifier(value: object) -> str:
    # Responses contain space-separated identifiers, e.g. "omid:br/… doi:… openalex:W…".
    if not isinstance(value, str):
        return ""
    dois = {_doi(pid) for pid in value.split() if pid.lower().startswith(("doi:", "10."))}
    return dois.pop() if len(dois) == 1 else ""


def _query_edges(seeds: list[str], direction: str, deadline: float) -> tuple[list, list]:
    directions = ("references", "citations") if direction == "both" else (direction,)
    edges, queries = {}, []
    blocked = ""
    for seed in seeds:
        for operation in directions:
            url = f"{_INDEX}/{operation}/doi:{quote(seed, safe='/')}"
            query = {"seed": seed, "direction": operation, "source": url}
            queries.append(query)
            if blocked:
                query.update(status="unverified", reason=blocked)
                continue
            rows, error = _fetch(url, os.environ.get("OPENCITATIONS_TOKEN", ""), deadline)
            if not isinstance(rows, list):
                query.update(status="unverified", reason=error or "invalid_response")
                if error in ("http_429", "http_401", "http_403"):
                    blocked = "skipped_after_" + error
                continue
            skipped, malformed = 0, 0
            for row in rows:
                if not isinstance(row, dict) or not row.get("citing") or not row.get("cited"):
                    malformed += 1
                    continue
                src, dst = _identifier(row["citing"]), _identifier(row["cited"])
                if (src if operation == "references" else dst) != seed:
                    malformed += 1
                    continue
                if not (src and dst) or src == dst:
                    skipped += 1
                    continue
                edge = edges.setdefault((src, dst), {"source": src, "target": dst, "oci": []})
                oci = row.get("oci")
                if isinstance(oci, str) and re.fullmatch(r"[0-9]+-[0-9]+", oci) and oci not in edge["oci"]:
                    edge["oci"].append(oci)
            status = "ok" if not malformed else "unverified" if malformed == len(rows) else "partial"
            query.update(status=status, rows=len(rows), skipped=skipped, malformed=malformed)
    return [edges[key] for key in sorted(edges)], queries


def _rank(edges: list, seeds: list[str], known: set[str], compare: bool) -> list:
    references, citations = defaultdict(list), defaultdict(list)
    for edge in edges:
        src, dst = edge["source"], edge["target"]
        if src in seeds and dst not in seeds:
            references[dst].append(src)
        if dst in seeds and src not in seeds:
            citations[src].append(dst)
    candidates = []
    for doi in references.keys() | citations.keys():
        cited_by, cites = references[doi], citations[doi]
        candidates.append({
            "doi": doi, "citedBySeeds": cited_by, "citesSeeds": cites,
            "connectedSeeds": len(set(cited_by + cites)), "inLibrary": doi in known if compare else None,
        })
    # Prioritize directional overlap. Mixed paths A → X → B aren't shared references.
    return sorted(candidates, key=lambda c: (
        -max(len(c["citedBySeeds"]), len(c["citesSeeds"])),
        -c["connectedSeeds"], bool(c["inLibrary"]), c["doi"],
    ))


def _enrich(nodes: list, deadline: float) -> dict:
    # https://help.openalex.org/data/works/pulled/ — preserve withdrawn works too.
    by_doi = {node["doi"]: node for node in nodes}
    params = {"filter": "doi:" + "|".join(by_doi), "include_pulled": "true",
              "select": "id,doi,title,publication_year,is_retracted,is_pulled", "per_page": len(nodes)}
    url = _WORKS + "?" + urlencode(params)
    key = os.environ.get("OPENALEX_API_KEY", "")
    payload, error = _fetch(url, "Bearer " + key if key else "", deadline)
    results = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(results, list):
        return {"source": _WORKS, "status": "unverified", "reason": error or "invalid_response",
                "unverified": list(by_doi)}
    for item in results:
        if not isinstance(item, dict):
            continue
        node = by_doi.get(_doi(item.get("doi")))
        if node is None:
            continue
        oid = item.get("id")
        if not isinstance(oid, str) or not re.fullmatch(r"https://openalex\.org/W[0-9]+", oid):
            continue
        node["openAlex"] = {
            "id": oid,
            "title": item["title"][:500] if isinstance(item.get("title"), str) else None,
            "year": item["publication_year"] if type(item.get("publication_year")) is int else None,
            "isRetracted": item["is_retracted"] if isinstance(item.get("is_retracted"), bool) else None,
            "isPulled": item["is_pulled"] if isinstance(item.get("is_pulled"), bool) else None,
        }
    unknown = [n["doi"] for n in nodes if n.get("openAlex", {}).get("isRetracted") is None
               or n.get("openAlex", {}).get("isPulled") is None]
    flagged = [n["doi"] for n in nodes if n.get("openAlex", {}).get("isRetracted")
               or n.get("openAlex", {}).get("isPulled")]
    return {"source": _WORKS, "status": "partial" if unknown else "ok",
            "unverified": unknown, "flagged": flagged}


def run(args: dict) -> dict:
    """Return a bounded graph for MCP. The optional JSON export includes all observed edges."""
    if set(args) - SCHEMA["properties"].keys():
        raise ValueError("Unexpected citation trail parameter")
    seeds = _doi_list(args, "dois")
    direction = args.get("direction", "both")
    limit = args.get("limit", 10)
    if direction not in SCHEMA["properties"]["direction"]["enum"]:
        raise ValueError("Use direction=references, citations or both")
    if type(limit) is not int or not 1 <= limit <= 35 or not isinstance(args.get("enrich", False), bool):
        raise ValueError("Expected integer limit (1–35) and boolean enrich")
    for name in ("run_dir", "out_path"):
        if name in args and (not isinstance(args[name], str) or not args[name].strip()):
            raise ValueError(f"Expected non-empty {name}")
    output = Path(args["out_path"]).expanduser() if "out_path" in args else None
    if output and (output.suffix.lower() != ".json" or output.exists() or output.is_symlink()):
        raise ValueError("Provide a new .json out_path (never overwrite)")
    known, library = _comparison(args)
    deadline = time.monotonic() + 25
    edges, queries = _query_edges(seeds, direction, deadline)
    candidates = _rank(edges, seeds, known, library["provided"])
    seed_nodes = [{"doi": d} for d in seeds]
    visible = seed_nodes + candidates[:limit]
    verified = any(query["status"] != "unverified" for query in queries)
    metadata = {"status": "not_requested"}
    if args.get("enrich"):
        metadata = _enrich(visible, deadline) if verified else {"status": "skipped"}
    partial = any(q["status"] != "ok" for q in queries) or metadata["status"] not in ("ok", "not_requested")
    report = {
        "ok": verified, "status": "unverified" if not verified else "partial" if partial else "ok",
        "partial": partial, "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "seeds": seed_nodes, "queries": queries, "library": library, "metadata": metadata,
        "edgeCount": len(edges), "candidateCount": len(candidates),
        "sharedReferences": sum(len(c["citedBySeeds"]) > 1 for c in candidates),
        "sharedCitingPapers": sum(len(c["citesSeeds"]) > 1 for c in candidates),
        "localMatches": sum(c["inLibrary"] is True for c in candidates) if library["provided"] else None,
        "note": "Edges run from citing to cited DOI. Index coverage is incomplete. "
                "An indexed link does not establish support for a claim. Check flagged works with the publisher.",
    }
    if output and verified:
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("x", encoding="utf-8") as stream:
            json.dump(dict(report, candidates=candidates, edges=edges), stream, ensure_ascii=False, indent=2)
        report["outPath"] = str(output.absolute())
    selected = {node["doi"] for node in visible}
    report.update(candidates=candidates[:limit], truncated=len(candidates) > limit,
                  edges=[e for e in edges if e["source"] in selected and e["target"] in selected])
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=DESCRIPTION)
    parser.add_argument("dois", nargs="+")
    parser.add_argument("--direction", default="both", choices=SCHEMA["properties"]["direction"]["enum"])
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--enrich", action="store_true")
    parser.add_argument("--run-dir", default=argparse.SUPPRESS)
    parser.add_argument("--out-path", default=argparse.SUPPRESS)
    try:
        result = run(vars(parser.parse_args()))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result["ok"] else 1)
