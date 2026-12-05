---
name: po-research-studio
description: >
  This skill should be used when the user asks to "deep read a paper",
  "run a Research Studio SOP", "profile or analyze an experiment dataset",
  "run literature review or topic ideation", "plan paper reproduction",
  "solve math modeling", or "fetch and run a GitHub SKILL.md"
  (运行六步精读、防编造综述、从零选题、文献复现、数学建模、可逆数据清洗与统计分析).
---

# PaperOrchestra Research Studio

- For tabular datasets, run `po_data_analysis(action='profile')` to inspect schema/outliers before launching `action='analyze'`.
- For structured workflows (`po_run_sop`), keep `include_memories=true` to apply saved lab preferences; for large inputs use `async_mode=true` and track via `po_job_manage`.
- Use `po_custom_skills(action='list')` to discover built-in and custom Markdown skills before importing, fetching, or running one.
