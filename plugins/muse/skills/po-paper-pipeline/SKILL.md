---
name: po-paper-pipeline
description: >
  This skill should be used when the user asks to "start a PaperOrchestra run",
  "generate a full LaTeX paper", "check PaperOrchestra models or templates",
  "monitor or resume a paper pipeline run", or "parse an intake form"
  (生成整篇论文、启动 PaperOrchestra 流水线、检查 19 套期刊会议模板与模型路由).
---

# PaperOrchestra Multi-Agent Paper Pipeline

Recommended execution sequence:
1. Validate readiness and templates with `po_check_environment`, `po_check_providers(ping=false)`, and `po_list_templates`.
2. Create or fetch the project (`po_parse_intake_form` if an intake doc is given, then `po_projects`). Supply real research ideas and experimental logs before starting a run.
3. Launch `po_start_paper_run` (or `po_projects(action='resume_run')`), return the `job_id` immediately, poll via `po_job_manage`, and inspect deliverables via `po_inspect_run`.
