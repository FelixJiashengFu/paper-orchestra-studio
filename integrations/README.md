# Integrations

Tools that work with a running PaperOrchestra Studio on the same machine.

| Folder | What it is | How to start |
| --- | --- | --- |
| [`live-workbench/`](live-workbench/) | Live workbench (实时论文工作台): a local web page for projects, runs, logs and subscription models | `node server.mjs --open` |
| [`qoder-plugin/`](qoder-plugin/README.md) | Plugin for Qoder Desktop | Install the `-qoder.zip` package |
| [`tool-tree/`](tool-tree/index.html) | One-page map of the Studio and Qoder tools | Open `index.html` in a browser |
| [`canvas-console/`](canvas-console/) | Collaboration console component (`.canvas.tsx`) | Load it in a host that supports canvas files |

Plugins for the other agent platforms are in [`plugins/`](../plugins/README.md).

## Live workbench

Needs Node.js 22+. On macOS you can double-click `start-panel.command` (the first time, right-click it and choose Open), on Windows `start-panel.cmd`. Closing that window stops the service.

- **运行** finds a run by project or status and filters its latest 100 log lines, which you can download.
- **项目** edits the materials. It shows which fields will change and checks for newer edits before it saves or starts a run. Drafts live in the browser tab, so save before closing it. For version history, use the desktop app.
- **LaTeX** edits a run's source and keeps your draft when you switch files or pages.
- **订阅模型** changes the model and effort of a run that is already going, pauses new calls and lists every call. It uses the same files as `paper-orchestra/tools/agent_panel.py`.

To show the log of a run started in a terminal, add `--run-log <file>`.

## Settings

| Variable | Purpose |
| --- | --- |
| `PAPER_ORCHESTRA_STUDIO_APP` | Studio's path, if it is not in the default place |
| `PAPER_ORCHESTRA_STUDIO_DATA_DIR` | Studio's data folder. Set the same value for Studio |
| `PAPER_ORCHESTRA_BACKEND_DIR` | The backend folder the live workbench reads subscription settings from |

[Writing and recovery guide](../docs/WRITING_1.7.en.md) · [Subscription mode](../docs/SUBSCRIPTION.md)
