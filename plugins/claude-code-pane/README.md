# PaperOrchestra sidebar for Claude Code (`/po-pane`)

Keeps a PaperOrchestra panel beside the chat. It shows the Studio connection, projects, runs (cost, tokens, stage times, citation audit), background jobs, the literature library and environment checks. It refreshes every 60 seconds and shows a message when a run changes state.

## Install

The sidebar calls the main plugin's tools, so install both, in the same version:

```bash
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio
claude plugin install paper-orchestra-pane@paper-orchestra-studio
```

Start a new session and run `/po-pane`.

## Use

- **分析台** searches projects, compares recent runs, checks library quality and ranks unread papers. These tools work locally and call no model.
- **分析台 → 推敲措辞** checks a manuscript. Enter the absolute path of a UTF-8 `.tex`, `.md`, `.markdown` or `.txt` file up to 1 MiB. It lists the first twelve suggestions with line and column, and does not change the file.
- Starting a run asks Claude to confirm the inputs, style and possible charges first. For the full check before generation, use the desktop app.
- "Open PDF" and "Show in folder" work on macOS, Windows, Linux and WSL. On Linux, "Show in folder" opens the folder without selecting the file.

Other hosts have no panel beside the chat. There, use the same tools or the interface opened by `po_open_workbench`.

## Development

```bash
claude --plugin-dir plugins/claude-code-pane           # load it from a checkout
claude plugin validate plugins/claude-code-pane
python3 plugins/scripts/verify_platforms.py            # also checks that every tool the panel calls exists
```

[All platforms](../README.md)
