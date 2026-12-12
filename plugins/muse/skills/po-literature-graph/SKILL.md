---
name: po-literature-graph
description: >
  This skill should be used when the user asks to "search academic papers across
  multiple databases", "import a DOI or paper PDF into the library", "build a
  citation knowledge graph and reading roadmap", or "export BibTeX or GB/T 7714
  references" (8源学术检索、导入文献库、生成知识图谱与阅读顺序、导出引文).
---

# PaperOrchestra Literature Library & Knowledge Graph

Use `po_literature_library` and `po_reference_sync`:
- Search (`search_online`), import (`import_doi`/`import_pdf` with `save_to_library=true`), curate via paginated `list`, synthesize reading order via `build_graph`, and export with `export_bib`.
- For Zotero/Overleaf sync (`po_reference_sync`), call `status` first. `overleaf_push` runs as a dry run until the user explicitly confirms and you pass `confirm_push=true`.

For observed forward/backward links, use po_citation_trail with 1–5 public
DOIs. Keep observed edges distinct from inferred thematic links. Use
po_evidence_search for local passage checks before claiming support.
