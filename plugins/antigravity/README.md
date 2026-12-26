# PaperOrchestra Studio for Google Antigravity

Adds 42 tools, 23 workflow skills, the auditor subagent and two embedded interfaces (Workbench and Tool Tree) to Antigravity. A second server with 71 tools controls the Studio desktop app when it is running.

## Install or update

From a clone of this repository:

```bash
python3 plugins/scripts/install.py --platform antigravity --apply
```

This copies the bundle to `~/.gemini/config/plugins/paper-orchestra-studio/`. You can also extract the `-antigravity.zip` package from the [latest release](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) into that folder.

After an update, restart Antigravity so it starts the new server. Turn the plugin on or off under **Customizations**.

Requirements: `python3` 3.9+ on `PATH`, and `node` 20+ for the desktop bridge.

## Use

Start with `po_check_environment`. Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`.

In the Workbench, **LaTeX 协同** shows the source next to the PDF. Select a line to highlight it in the PDF, or click in the PDF to jump to the source.

## Settings

Add these to `env` in `mcp_config.json` if the defaults do not fit:

| Variable | Purpose |
| --- | --- |
| `PAPER_ORCHESTRA_REPO` | Backend folder. Found automatically from Studio's settings or `~/paper-orchestra` |
| `PAPER_ORCHESTRA_PYTHON` | Python for backend scripts. Defaults to the backend's `.venv` |
| `PO_DEFAULT_PDF_DIR`, `PO_DEFAULT_HTML_DIR` | Default folders for exported reports |

## Notes

- The servers are registered as `po` and `app`, which keeps tool names within Antigravity's 64-character limit. Allowlists written before version 1.6 use `paper_orchestra` and `paper_orchestra_bridge` and need the new prefixes.
- Contents: `plugin.json`, `mcp_config.json`, `server/` (Python), `mcp/` (Node.js), `skills/`, `agents/` and `assets/ui/`.

[All platforms](../README.md) · [Subscription mode](../../docs/SUBSCRIPTION.md)
