---
name: po-submission-latex
description: >
  This skill should be used when the user asks to "edit a LaTeX file",
  "compile paper with SyncTeX", "export an Overleaf zip package",
  "run Nature manuscript audit", "verify citations online", "prepare an arXiv
  submission package", "check double-blind anonymity", "diagnose LaTeX log
  errors", "generate a latexdiff PDF", or "run Lean 4 proof audit"
  (LaTeX 协同编辑、SyncTeX 编译定位、Overleaf 导出、Nature 论文体检、双盲检查、Lean 4 核查).
---

# PaperOrchestra LaTeX Workbench & Pre-Submission Audit

- **Editing & Compiling (`po_latex_workbench`, `po_latex_copilot`)**: Always `open` and `read` first to obtain `expected_mtime_ms` before calling `save`, then `compile` and verify a clean log before `export_overleaf`.
- **Auditing (`po_submission_audit`, `po_revision_toolkit`)**: Combine `manuscript-audit`, `cite-online`, `blind` (when double-blind), `preflight`, and `retraction_check` before packaging `arxiv`. Never report failed/offline lookups as clean.
- **Zotero & Overleaf (`po_reference_sync`)**: Check `status` first. `overleaf_push` stays a dry run until the user explicitly approves and you pass `confirm_push=true`.
