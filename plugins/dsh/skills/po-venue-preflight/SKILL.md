---
name: po-venue-preflight
description: >
  This skill should be used when the user asks to "choose a venue",
  "check submission requirements", "run a desk-reject preflight",
  "fit the page limit", "retarget the paper to another venue",
  "prepare the camera-ready version", or "write a cover letter"
  (选刊选会、投稿要求核对、Desk-Reject 预检、页数压缩、换模板改投、Camera-Ready、投稿信).
---

# PaperOrchestra Venue Selection, Preflight & Camera-Ready

1. **Shortlist venues**:
   - Call `po_list_templates` for the bundled templates, then `po_list_templates(name='<template>')` for a candidate's `venue.json` editorial rules where present. Ask the user for the official call for papers (URL or file) for limits, deadlines, or policies not in `venue.json`; tag unreadable requirements `【不可核实】`.
   - Rank at most five candidates by scope fit, contribution type, and evidence strength, with a one-line rationale each.

2. **Requirements card & deterministic preflight**:
   - Record page/word limits (and exclusions), anonymity policy, reference style, forbidden packages, required statements, and supplementary rules.
   - Run `po_revision_toolkit(action='preflight')` passing `max_pages`, `max_words`, `max_abstract_words`, `anonymous`, `required_statements`, `forbidden_packages`, and `forbid_abstract_citations` (also detects negative `\vspace`, margin shrinks, and line-spacing cheats automatically), plus `retraction_check`.
   - Run `po_submission_audit` (`manuscript-audit`, `blind` if double-blind, `cite-online`, `diagnose`, `author-report`) after `po_latex_workbench(action='compile')`.

3. **Fit page budget without altering claims**:
   - Trim in priority order: redundant restatements, over-long related work, oversized floats/whitespace, appendix-eligible derivations. Never introduce negative `\vspace` or margin/font hacks. Edit explicit line ranges with `po_latex_copilot(action='edit')`, recompile, and recount.

4. **Retarget & camera-ready**:
   - Retarget by updating `template_name` on `po_projects` (keep prior runs untouched). For camera-ready, de-anonymize using only user-supplied acknowledgements/funding, re-audit, package via `arxiv` / `export_overleaf` / `copy_pdf`, and draft a one-page factual cover letter.

Report findings as **Blocking (desk-reject risk)**, **Warnings**, and **Ready** with file, line, and requirement checked.

For decomposed Unicode in .bib files, try po_source_cleanup(action="bib_nfc")
in preview mode. For an arXiv source copy use action="arxiv_clean". Recompile
the resulting copy and check missing figures. Never replace the author's source.
