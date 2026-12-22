# Integrations

Live Workbench 1.7 keeps separate in-memory drafts for open projects, shows which fields will change, and checks the revision again before starting a run from the project editor. Save before closing or reloading the browser tab. The desktop app provides persistent material history. [Writing and recovery](../docs/WRITING_1.7.en.md)

Companion tools that talk to a running PaperOrchestra Studio desktop app through its local Codex/plugin bridge (`codex_bridge.rs`).

| Folder | What it is | How to run |
| --- | --- | --- |
| `qoder-plugin/` | Qoder Desktop plugin: an MCP server (`mcp/server.mjs`) plus the `paper-orchestra-studio` skill, exposing Studio's projects, runs, research workshops, LaTeX and submission tools. Since v1.2.0 it also bundles the shared Python MCP server and `po-*` skills (see `plugins/README.md`). | Zip the folder and install it as a local Qoder plugin. See its README. |
| `live-workbench/` | 实时论文工作台: a local Node server and web panel that polls Studio and shows projects, runs and logs live. Its 订阅模型 page switches the subscription-mode model and effort of a running pipeline and shows every call (same files as `paper-orchestra/tools/agent_panel.py`). | `node server.mjs --open` (Node 22+), or double-click `start-panel.cmd` on Windows / `start-panel.command` on macOS (the first time a downloaded copy is opened, right-click it → Open). Add `--run-log <file>` to show a terminal run's log on that page. |
| `tool-tree/` | Single-page map of the Studio × Qoder tools and how they work together. | Open `index.html` in a browser. |
| `canvas-console/` | Canvas collaboration console component (`.canvas.tsx`). | Load it in a canvas host that supports `.canvas.tsx` files. |

Set `PAPER_ORCHESTRA_STUDIO_APP` / `PAPER_ORCHESTRA_STUDIO_DATA_DIR` when Studio is installed somewhere other than the default location.
