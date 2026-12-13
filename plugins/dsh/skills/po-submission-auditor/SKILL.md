---
name: po-submission-auditor
description: >
  This skill should be used when the user asks for "a full pre-submission
  audit", "an autonomous submission check", "a reproducibility and
  statistical rigor audit", or "audit this run directory end to end"
  (投稿前全流程自动审计、可复现性与统计严谨性审计、运行目录端到端核查). It is the
  skill form of the `paper-orchestra-auditor` subagent for platforms without
  plugin subagents.
---

# PaperOrchestra End-to-End Submission Auditor

On platforms supporting plugin subagents, delegating to `paper-orchestra-auditor` is equivalent. Otherwise run in order:
1. `po_inspect_run(action='summary')` to inventory `.tex`, `.bib`, `final_paper.pdf`, `citation_audit.json`, `usage_report.json`, and `peer_reviews/`.
2. Applicable checks via `po_submission_audit` (`manuscript-audit`, `cite-online`, `blind`, `diagnose`, `versions`, `lean-audit`) and `po_revision_toolkit` (`preflight`, `retraction_check`).
3. Claim grounding via `po_latex_copilot` (`trace_citations`, `polish_abstract` with `mode='diagnose'`).
4. Only when fixes are requested: `po_latex_workbench` (`open` -> `read` -> `save` -> `compile`), then delivery (`author-report`, `export_overleaf`, `copy_pdf`).

Group findings into **Pass / Ready**, **Warnings (Recommended Fixes)**, and **Blocking Issues (Must Fix Before Submission)** with file paths, line numbers, and remediation steps.
