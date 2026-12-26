# PaperOrchestra Studio for Claude Code and Claude Desktop

Adds 42 tools, 8 resources, 8 prompts, 23 workflow skills and the `paper-orchestra-auditor` subagent. A second server with 71 tools controls the Studio desktop app when it is running.

## Install

**Claude Code**

```bash
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio
```

Later, update with `claude plugin marketplace update paper-orchestra-studio` and `claude plugin update paper-orchestra-studio@paper-orchestra-studio`, then start a new session.

**Claude Desktop, Cowork.** Download the `.plugin` file from the [latest release](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) and upload it under **Customize → Plugins → Upload plugin**.

**Claude Desktop, chat.** Open the `.mcpb` file from the same page. Or, from a clone, run `plugins/claude-desktop/scripts/install-claude-desktop.sh`. The script copies the server to `~/.local/share/paper-orchestra-studio-plugin/`, backs up `claude_desktop_config.json` and adds the server to it. Restart Claude Desktop afterwards. Both of these provide the tools without the skills.

Requirements: `python3` 3.9+, and `node` 20+ for the desktop bridge.

## Use

Start with `po_check_environment`. Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`.

The Workbench edits LaTeX next to a PDF preview with two-way SyncTeX, improves abstracts and exports reports.

[All platforms](../../README.md) · [Claude Code sidebar](../../claude-code-pane/README.md) · [Subscription mode](../../../docs/SUBSCRIPTION.md)
