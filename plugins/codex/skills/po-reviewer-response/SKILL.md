---
name: po-reviewer-response
description: >
  This skill should be used when the user asks to "write a rebuttal",
  "respond to reviewers", "triage review comments", "draft a response letter",
  "plan a revision", or "prepare a revised manuscript with tracked changes"
  (审稿意见分拣、逐条回复审稿人、Rebuttal、修回信、修订稿与改动对比).
---

# PaperOrchestra Reviewer Response & Revision

1. **Gather reviews & open source**: Use real pasted/file reviews or simulated `peer_reviews/` via `po_inspect_run`, and open/read the manuscript via `po_latex_workbench` (keep `mtimeMs` for conflict-safe saves).
2. **Triage atomically**: Start from `po_revision_toolkit(action='review_matrix')` so every atomic reviewer point gets its own row (`ID`, short quote, type, severity, action `accept` / `partially accept` / `respectfully decline`, evidence needed, target location). Never merge distinct points. Tag rows requiring unsupplied results as `【不可核实】 needs author input` and ask the user before drafting.
3. **Ground before writing**: Verify literature points via `po_latex_copilot(action='trace_citations')`, `po_literature_library`, and `cite-online`; recompute data claims via `po_data_analysis`.
4. **Revise & diff**: Edit via `po_latex_copilot` or `po_latex_workbench`, recompile cleanly, and generate tracked changes via `po_submission_audit(action='diff', only_changed_pages=true)` against the `.edit_backup/` baseline.
5. **Draft response letter**: Open with thanks and a 3–5 line summary of main changes. Per comment: quote -> **Response** (direct answer first; declines state reason and clarification) -> **Changes** (exact section/line and quoted post-compile text). Respect venue length caps and export via `po_export_document`.

Keep tone factual and courteous; never argue with a reviewer's motives, and ensure every claimed change exists in the compiled revision.
