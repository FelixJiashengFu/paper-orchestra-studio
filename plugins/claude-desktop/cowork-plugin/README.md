# PaperOrchestra Studio — Claude Desktop / Cowork Plugin

The Claude Desktop Cowork and Claude Code plugin (v1.6.0) includes **42 model-visible MCP tools and 1 app-only snapshot**, **8 resources** with the Workbench and Tool Tree MCP Apps, **8 prompts**, **23 workflow skills**, and the `paper-orchestra-auditor` subagent. Use the Workbench to edit LaTeX alongside a SyncTeX PDF preview, revise abstracts, and export reports.

Open the **Analysis** tab with `po_open_workbench` and `{"tab":"insights"}`. Use `⌘K` or `Ctrl+K` to find a project or tool. In a text-only host, request `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html` to view the project map offline.

## Installation Options

### 1. Claude Desktop Cowork (Recommended `.plugin` Archive)
1. Build or locate `../dist/paper-orchestra-studio.plugin`.
2. Open **Claude Desktop → Customize → Plugins → Upload plugin** and select `paper-orchestra-studio.plugin`.

### 2. Claude Desktop Chat (`claude_desktop_config.json`)
Run `../scripts/install-claude-desktop.sh` (which installs the zero-dependency server into `~/.local/share/paper-orchestra-studio-plugin/` and safely merges `mcpServers["paper-orchestra-studio"]` with backup), then restart Claude Desktop.

### 3. Claude Code CLI
```bash
claude plugin validate ./cowork-plugin
```
Add or install the directory as a local plugin/marketplace entry to expose all skills, the auditor agent, and MCP tools directly in Claude Code sessions.
