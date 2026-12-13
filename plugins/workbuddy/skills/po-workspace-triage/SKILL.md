---
name: po-workspace-triage
description: >
  Inspect a workspace, identify missing project inputs and compare individual runs. Use for 整理课题、项目查缺、运行对比、失败分析.
---

# Workspace triage

1. Call `po_workspace_overview` for counts, project IDs and recent run IDs. Respect `limited`. Search specific titles or run IDs with `po_workspace_search` when the recent window is incomplete.
2. Use `po_project_readiness` for the requested project. Treat an empty value as a question for the author. A model name does not confirm provider availability.
3. For 2–8 distinct runs use `po_run_compare`. Show the template, models, stage, elapsed time and exit status side by side. A null time is unknown. A saved PDF path alone does not establish that a file still exists.
4. Separate logged facts from suspected causes. Do not resume a job, launch a provider probe or change settings without authorization.
