# PaperOrchestra Studio — Claude Desktop / Cowork Plugin

The Claude Desktop Cowork and Claude Code plugin (v1.5.0) includes **29 model-visible MCP tools and 1 app-only snapshot**, **6 resources** with the Workbench and Tool Tree MCP Apps, **5 prompts**, **19 workflow skills**, and the `paper-orchestra-auditor` subagent. Use the Workbench to edit LaTeX alongside a SyncTeX PDF preview, revise abstracts, and export reports.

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
