---
name: po-compute-memory
description: >
  This skill should be used when the user asks to "save research preferences or
  long-term memory", "check or test an SSH GPU server", "run a command or copy
  files on a remote GPU host", or "export a report to interactive HTML, Word,
  PDF, or Google Drive" (长期科研记忆、SSH/GPU 算力监控与传输、导出交互式 HTML/Word/PDF/Google Drive).
---

# PaperOrchestra Compute, Memory & Document Export

- Persist standing lab conventions via `po_compute_and_memory` (`save_memory` / `save_preferences`) so future SOPs and paper runs reuse them automatically.
- Register and probe remote GPU hosts (`save_host` -> `test_host`) before dispatching `exec_ssh` or `scp_transfer`.
- Check exporter readiness via `po_export_document(action='status')` before exporting Markdown reports to HTML (`interactive_html=true` by default), DOCX, PDF, or Google Drive.
