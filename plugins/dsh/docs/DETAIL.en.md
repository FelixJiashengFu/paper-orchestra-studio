# PaperOrchestra Studio for DeepSeek Harness (DSH)

Brings the full **PaperOrchestra Studio v1.7.0** scientific writing & research toolkit and interactive UI natively into DeepSeek Harness:

In the DSH sidebar, open **PaperOrchestra → 分析台**. Use `⌘K` or `Ctrl+K` to find a project or tool. In a text-only host, request `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html` to view the project map offline.

- **Left-Sidebar Workbench & Tool Tree**: open **PaperOrchestra** directly from DSH's left sidebar to switch between the interactive **Workbench** and **Tool Tree** UIs.
- **Core Python MCP Server (`paper_orchestra`, 42 model-visible tools + resources)**: end-to-end paper pipeline, 8-source academic literature search, bidirectional citation trails (`po_citation_trail`), local evidence search (`po_evidence_search`), prose lint (`po_prose_lint`), source cleanup, BagIt bundles, LaTeX workbench, and Nature/venue submission audits.
- **Optional Studio Desktop Bridge (`paper_orchestra_bridge`, 71 tools)**: drives a running `PaperOrchestra Studio` desktop app (projects, runs, Live Edit, figure revision, literature library).
- **23 Bundled Workflow Skills**: registers `po-paper-pipeline`, `po-research-studio`, `po-citation-trail`, `po-evidence-search`, `po-submission-auditor`, `po-submission-latex`, and all other shared `po-*` skills directly in DSH's skill catalog.
- **On-Demand Tool Loading & `/po-status`**: defaults to `toolLoading: "on-demand"` (DSH `0.3.0+`) to keep the prompt compact, with `/po-status` for quick diagnostics.

## Configuration

Edit settings in DSH **Plugins → PaperOrchestra Studio** or in `cordis.patch.yml`:

| Option | Default | Description |
| --- | --- | --- |
| `toolLoading` | `on-demand` | `on-demand` loads tools via `load_tools`; `eager` exposes all schemas upfront |
| `enableSidebarPanel` | `true` | Enable the left-sidebar interactive Workbench & Tool Tree panel |
| `enableDesktopBridge` | `true` | Mount the 71 Studio Desktop bridge tools |
| `enableSkills` | `true` | Register the 23 bundled `po-*` skills |
| `python` | `auto` | Python 3.11+ path (`auto`, `python3`, or absolute path) |
| `node` | `auto` | Node.js 22+ path (`auto`, `node`, or absolute path) |
| `toolCallTimeoutMinutes` | `15` | Per-tool-call timeout in minutes |
| `repoDir` / `outputRoot` | `""` | Override `PAPER_ORCHESTRA_REPO` / `PAPER_ORCHESTRA_OUTPUT_ROOT` |

## Smoke Test

- After restarting DSH, click **PaperOrchestra** in the left sidebar to open the interactive Workbench & Tool Tree.
- In chat, run `/po-status` or ask the agent to call `po_check_environment`.
