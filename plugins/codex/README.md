# PaperOrchestra Studio for OpenAI Codex

Adds 42 tools, 8 resources, 8 prompts and 23 workflow skills. A second server with 71 tools controls the Studio desktop app when it is running.

## Install

```bash
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio   # or the path of a clone
```

Then enable **PaperOrchestra Studio** in the Plugins view of the Codex or ChatGPT desktop app, or in `~/.codex/config.toml`:

```toml
[plugins."paper-orchestra-studio@paper-orchestra-studio"]
enabled = true
```

Requirements: `python3` 3.9+ on `PATH`, and `node` 20+ for the desktop bridge. On Windows without `python3`, change `"command": "python3"` to `"python"` in `.mcp.json`.

## Use

Start with `po_check_environment`. Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`.

## Notes

- Codex plugins cannot include subagents, so the auditor ships as the `po-submission-auditor` skill.
- `PAPER_ORCHESTRA_REPO`, `PAPER_ORCHESTRA_PYTHON`, `PO_DEFAULT_PDF_DIR` and `PO_DEFAULT_HTML_DIR` are read from your environment.
- Contents: `.codex-plugin/plugin.json`, `.mcp.json`, `server/` (Python), `mcp/` (Node.js), `skills/` and `assets/ui/`.

[All platforms](../README.md) · [Subscription mode](../../docs/SUBSCRIPTION.md)
