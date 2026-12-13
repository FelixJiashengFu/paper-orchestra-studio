---
name: paper-orchestra-studio
description: Use the running PaperOrchestra Studio desktop app through its local bridge to manage manuscript projects, run scientific writing and research workflows, work with its literature and figures, and edit, audit, or export LaTeX and documents. Use when the user names Studio or PaperOrchestra, or wants to reuse an existing Studio project, run, or artifact.
---

# PaperOrchestra Studio

Use the Studio bridge MCP tools when interacting with the running desktop app (`studio_status` for connection checks, `open_studio` for GUI views):
- **Workflow discipline**: Pass `queryOnline: false` in `run_sop_workflow` when the user wants offline literature behavior; open Studio's figure tab for interactive drag selection; supply a new destination for `copy_run_pdf`, `export_markdown_document`, arXiv, or `latexdiff` outputs.
- **Job vs. Run IDs**: A bridge `jobId` (tracked with `job_status`) is distinct from a paper pipeline `runId` (tracked with `list_runs` / `get_run_logs`).
- **Retry & delete safety**: When a request outcome is uncertain, query the returned ID before retrying. Only invoke destructive delete/restore tools for the exact target and scope explicitly requested by the user.
