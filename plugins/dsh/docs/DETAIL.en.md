# PaperOrchestra Studio for DeepSeek Harness (DSH)

Brings the full **PaperOrchestra Studio v1.5.0** scientific writing & research toolkit natively into DeepSeek Harness:

- **Core Python MCP Server (`paper_orchestra`, 29 model-visible tools + resources)**: end-to-end paper pipeline, 8-source academic literature search, bidirectional citation trails (`po_citation_trail`), local evidence search (`po_evidence_search`), prose lint (`po_prose_lint`), source cleanup, BagIt bundles, LaTeX workbench, and Nature/venue submission audits.
- **Optional Studio Desktop Bridge (`paper_orchestra_bridge`, 71 tools)**: drives a running `PaperOrchestra Studio` desktop app (projects, runs, Live Edit, figure revision, literature library).
- **19 Bundled Workflow Skills**: registers `po-paper-pipeline`, `po-research-studio`, `po-citation-trail`, `po-evidence-search`, `po-submission-audit`, `po-submission-latex`, and all other shared `po-*` skills via DSH's filesystem skill provider.
- **On-Demand Tool Loading & `/po-status`**: defaults to `toolLoading: "on-demand"` (DSH `0.3.0+`) to keep the prompt compact, with `/po-status` for quick diagnostics.

## Configuration

Edit settings in DSH **Plugins → PaperOrchestra Studio** or in `cordis.patch.yml`:

| Option | Default | Description |
| --- | --- | --- |
| `toolLoading` | `on-demand` | `on-demand` loads tools via `load_tools`; `eager` exposes all schemas upfront |
| `enableDesktopBridge` | `true` | Mount the 71 Studio Desktop bridge tools |
| `enableSkills` | `true` | Register the 19 bundled `po-*` skills |
| `python` | `auto` | Python 3.11+ path (`auto`, `python3`, or absolute path) |
| `node` | `auto` | Node.js 22+ path (`auto`, `node`, or absolute path) |
| `toolCallTimeoutMinutes` | `15` | Per-tool-call timeout in minutes |
| `repoDir` / `outputRoot` | `""` | Override `PAPER_ORCHESTRA_REPO` / `PAPER_ORCHESTRA_OUTPUT_ROOT` |

## Notes

- DSH does not render SEP-1865 `ui://` MCP Apps inline (`po_ui_snapshot` is intentionally excluded from model use). Use the `PaperOrchestra Studio` desktop app or browser `live-workbench` for interactive SyncTeX or circle-figure editing.
- After enabling the plugin, run `/po-status` or ask the agent to call `po_check_environment`.
