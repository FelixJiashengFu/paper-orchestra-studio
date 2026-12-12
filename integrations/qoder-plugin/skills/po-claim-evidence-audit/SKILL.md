---
name: po-claim-evidence-audit
description: >
  This skill should be used when the user asks to "verify the claims in my
  paper", "check claims against evidence", "audit reported numbers",
  "check for overclaiming", "write a data availability statement",
  "write an AI-use disclosure", or "run a reproducibility checklist"
  (论断与证据核对、数字一致性核查、过度表述检查、数据可用性声明、AI 使用声明、可复现性清单).
---

# PaperOrchestra Claim-Evidence & Research Integrity Audit

1. **Extract the claim ledger**: Read the manuscript via `po_latex_workbench` and list each empirical or comparative claim (`ID`, verbatim sentence, file/line, type: quantitative / comparison / causal / novelty / generality).
2. **Attach evidence**:
   - Citations: `po_latex_copilot(action='trace_citations')`, `po_submission_audit(action='cite-online')`, and `po_literature_library` when verifying what a source actually states.
   - Floats & data: cross-check text numbers against table/figure values and recompute user-provided data via `po_data_analysis`.
3. **Grade each claim**:
   - `Supported`【原文】: evidence found and consistent.
   - `Weakened`【审读推导】: wording exceeds evidence (e.g. "significantly" without a test, partial baseline "state of the art", causal verb for correlation). Propose minimal rewording.
   - `Unsupported`【不可核实】: no evidence located; flag mismatches across abstract/body/tables and missing `n`, dispersion, or test names.
4. **Reproducibility & disclosures**:
   - Run `po_revision_toolkit` (`reporting_checklist`, `retraction_check`) and `po_submission_audit(action='lean-audit')` if applicable, then verify code/data locations, seeds, hardware, hyperparameters, splits, licences, run count, and compute budget.
   - Draft data/code availability, AI-use disclosure (grounded in `usage_report.json` from `po_inspect_run`), competing interests, ethics, and funding strictly from supplied facts, leaving unknowns as explicit `TODO`.

Deliver a ledger table (`claim`, `grade`, `evidence`, `fix`) plus the statements; export via `po_export_document` if requested.

For selected local originals, use po_evidence_search before grading. Report
physical PDF page numbers or line ranges and inspect every match for negation.
Use po_prose_lint for possible overclaims and statistical qualifiers.
