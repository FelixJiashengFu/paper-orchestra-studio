"""Opt-in discovery. Never imports a skill body, runs its code or visits its URL."""
from __future__ import annotations

import hashlib
from pathlib import Path

GOOGLE = ("google-deepmind/science-skills", "370f8f33e5bb27dffe8289ea9bdec436686613ce", "Apache-2.0")
KDENSE = ("K-Dense-AI/scientific-agent-skills", "06ce43d059369d7e1d7c3dad9f9df57c120f9368", "MIT")

# SHA-256 of SKILL.md bytes from each upstream commit. No upstream prompts are bundled.
CATALOG = (
    ("literature-search-arxiv", "literature", GOOGLE, "cf34cb55b68d40066fcd6079b5935b187635b6b2282686b35edeade9c0375b13"),
    ("literature-search-openalex", "literature", GOOGLE, "a5f14431da02b9884339e690025b69957ada90224ea7594548db164441be1681"),
    ("literature-search-europepmc", "literature", GOOGLE, "2ebc8a36621fee6d3c5305243bde17a4628cd8c05bf93aea703c631c9c65e459"),
    ("literature-search-biorxiv", "literature", GOOGLE, "7878c093a6978c6160540314b7e19603701293c42d7cb5db92374a06dde04a20"),
    ("pubmed-database", "literature", GOOGLE, "6e22195dacccca2dea93bc0db48d6630cbdc3d38c589ee40a589fd5957b3f230"),
    ("pubchem-database", "chemistry", GOOGLE, "1def82598b98268645f4f88e9ad0ce79654a6ec84525a1cadc1eb1cde1f09b01"),
    ("chembl-database", "chemistry", GOOGLE, "04ab874e6f2ed24653f2db072224e079c5fbb708752a89dfa61b7da11787feb9"),
    ("citation-management", "literature", KDENSE, "dc79fe1e8438dcf598040615d5323360c6a7ed0b868fc3ffc82512c871a1e3ff"),
    ("literature-review", "literature", KDENSE, "16a9e85bcdcb9bb859e1646bf836e51b22900445ba2e367d8d75be05b5a5cba8"),
    ("statistical-analysis", "analysis", KDENSE, "e112848726b3713267cac65e4e2c15491a0a26ee1ed628db01195f7e43f97997"),
    ("scientific-writing", "writing", KDENSE, "511a2096bebecd8cf0f8212b9d262d37154ae1ba566eb385d93ac968682edbd1"),
    ("markdown-mermaid-writing", "writing", KDENSE, "c28a9d602fc5b55e9fa80cff493b045bb70d3cec47e2288e38051744337214c4"),
    ("scientific-visualization", "figures", KDENSE, "8cbde7cdc10d959cf72cfd08335cc8ce996247eee6ebdb900eb64a4cb0ff34a3"),
    ("scientific-schematics", "figures", KDENSE, "e15d761ef88013c98fd5b19cc144aba7336e20dbadf340db17bd1ba2227d1d69"),
    ("peer-review", "review", KDENSE, "a042ccdc76d3399431b9a6c4cd4f98968eab964b1c14baeea4d9e73de82c7d19"),
    ("venue-templates", "review", KDENSE, "8607993327f451cc6b9d7ca7502c0e7d5f5060954fec12e2ea779d96841e78b5"),
    ("latex-posters", "presentation", KDENSE, "4350dc80280fea210f9682991103445e97c58504ddd14e7a26f3d84e2fee5837"),
    ("scientific-slides", "presentation", KDENSE, "b1d34b81d30789f561bd4ee3ddb373c9fb84bed25086794bebd842af46afbad6"),
)

# Prefer the host's own skill runner. A copied SKILL.md alone loses its scripts and references.
WORKFLOWS = {
    "literature": ["po_literature_library", "po_citation_trail", "po_evidence_search"],
    "chemistry": ["po_literature_library", "po_evidence_search"],
    "analysis": ["po_data_analysis", "po_research_bundle"],
    "writing": ["po_latex_copilot", "po_prose_lint"],
    "figures": ["po_figure_studio"],
    "review": ["po_revision_toolkit", "po_submission_audit", "po_source_cleanup"],
    "presentation": ["po_export_document"],
}


def discover(stage="all", home=None):
    """Look only for known names in conventional user-level Agent Skills directories."""
    if stage != "all" and stage not in WORKFLOWS:
        raise ValueError("Unknown workflow stage")
    base = home or Path.home()
    items = []
    for name, group, (repo, rev, license_id), expected in CATALOG:
        if stage not in ("all", group):
            continue
        slug = name.replace("-", "_") if repo == GOOGLE[0] else name
        copies = []
        for host in (".agents", ".codex", ".claude"):
            path = base / host / "skills" / name / "SKILL.md"
            try:
                if not path.is_file():
                    continue
                # Whole skill directories can be linked by the package manager.
                # Do not read redirected files or print untrusted frontmatter.
                if path.is_symlink() or path.stat().st_size > 1024**2:
                    state = "unchecked"
                else:
                    with path.open("rb") as f:
                        digest = hashlib.sha256(f.read(1024**2+1)).hexdigest()
                    state = "match" if digest == expected else "different"
            except OSError:
                state = "unchecked"
            copies.append({"root": host, "status": state})
        items.append({
            "name": name, "stage": group, "upstream": f"https://github.com/{repo}/tree/{rev}/skills/{slug}",
            "repositoryLicense": license_id, "expectedSha256": expected, "copies": copies,
            "studioTools": WORKFLOWS[group],
        })
    return {"ok": True, "skills": items, "count": len(items), "found": sum(bool(i["copies"]) for i in items),
            "note": "Only SKILL.md bytes are compared. A match does not verify companion scripts, trust, "
                    "host activation or data licenses. No skill is installed or executed."}
