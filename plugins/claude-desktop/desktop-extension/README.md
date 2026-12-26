# PaperOrchestra Studio extension for Claude Desktop (`.mcpb`)

Adds the 42 `po_*` tools and the embedded Workbench and Tool Tree to Claude Desktop. It needs Python 3.9+ and installs no packages. For the workflow skills and the auditor subagent as well, use the [Cowork plugin](../cowork-plugin/README.md).

## Install

Download the `.mcpb` file from the [latest release](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) and open it with Claude Desktop.

All settings are optional:

| Setting | Purpose |
| --- | --- |
| PaperOrchestra Backend Directory | Path to `paper-orchestra/`. Found automatically from Studio's settings or `~/paper-orchestra` |
| Backend Python Executable | Python with the scientific packages. Defaults to the backend's `.venv` |
| Default PDF Output Directory | Where exported PDFs go when no path is given |
| Default HTML Output Directory | Where exported HTML reports go |

## Use

Start with `po_check_environment`. Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`.

To build the extension from a clone, run `python3 plugins/claude-desktop/scripts/build-packages.py`. [All platforms](../../README.md)
