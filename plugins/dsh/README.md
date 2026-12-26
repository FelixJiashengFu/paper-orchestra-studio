# PaperOrchestra Studio for DeepSeek Harness (DSH)

Adds PaperOrchestra to DeepSeek Harness 0.3.0 or later:

- **A panel in the left sidebar** with the Workbench (projects, runs, analysis, LaTeX) and the Tool Tree.
- **42 tools** that work without the desktop app: paper runs, literature search in 8 sources, citation trails, evidence search, figures, LaTeX and submission checks.
- **71 more tools** that control the Studio desktop app when it is running.
- **23 workflow skills** and the `/po-status` command, which shows what was found and connected.

Tools load on demand to keep the context small, and calls may take up to 15 minutes. The plugin has no runtime dependencies and finds Python and Node.js by itself, also when DSH is started from the Dock.

## Install

### From GitHub

In DSH Desktop, open **Plugins** and install from `github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh`. If you use the command line, use the CLI bundled with Desktop. A separate npm installation of `dsh` may refuse to manage the desktop profile. On macOS:

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

If you install by hand inside `~/.dsh/profiles/desktop`, also list `"dsh-paper-orchestra-studio"` under `dsh.profile.bundles` in `package.json`. The Plugins view does this for you.

### From a clone

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "link:/absolute/path/to/paper-orchestra-studio/plugins/dsh"
```

## Check it

After restarting or reloading DSH:

1. Click **PaperOrchestra** in DSH's **left sidebar**. Check that the Workbench shows your projects, open the Tool Tree and return to the Workbench from a tool card.
2. Run `/po-status` in chat to verify Python, Node, bundled skills (`23`), sidebar panel state, and `mcpManager` status.
3. Ask the assistant to run `po_check_environment` (loaded via `mcp__paper_orchestra__load_tools` when `on-demand` is active).

In the sidebar, **PaperOrchestra → 分析台** opens the analysis tools. Press `⌘K` or `Ctrl+K` to find a project or tool.

If the panel stays blank with HTTP 400 while both servers are connected, the installed copy is older than 1.6. Update the plugin and restart DSH. Keep host authentication on.

## Settings

| Field | Default | Purpose |
| --- | --- | --- |
| `python` | `"auto"` | Python interpreter path (`"auto"`, `"python3"`, or explicit path) |
| `node` | `"auto"` | Node.js interpreter path (`"auto"`, `"node"`, or explicit path) |
| `toolLoading` | `"on-demand"` | `"on-demand"` or `"eager"` |
| `enableSidebarPanel` | `true` | Show the panel in the left sidebar |
| `enableDesktopBridge` | `true` | Start `paper_orchestra_bridge`, the 71 desktop app tools |
| `enableSkills` | `true` | Register the 23 skills |
| `toolCallTimeoutMinutes` | `15` | Timeout per MCP tool call in minutes (`1`–`120`) |
| `startupTimeoutSeconds` | `30` | Stdio MCP server startup timeout in seconds (`5`–`120`) |
| `repoDir` | `""` | Override `PAPER_ORCHESTRA_REPO` |
| `pluginDataDir` | `""` | Override `PAPER_ORCHESTRA_PLUGIN_DATA` |
| `outputRoot` | `""` | Override `PAPER_ORCHESTRA_OUTPUT_ROOT` |
| `studioApp` | `""` | Override `PAPER_ORCHESTRA_STUDIO_APP` |
| `studioDataDir` | `""` | Override `PAPER_ORCHESTRA_STUDIO_DATA_DIR` |
| `hostAgent` | `""` | Optional `PO_HOST_AGENT` override (`""` uses `.env`) |

## Notes

- **Regression tests**: run `npm test` from this directory. For a real Cordis and WebServer test on macOS, use Desktop's own runtime. This creates an isolated host with temporary credentials and a test database.

  ```bash
  DSH_APP="/Applications/DeepSeek Harness.app/Contents"
  DSH_RUNTIME_ROOT="$DSH_APP/Resources/app.asar/dsh" ELECTRON_RUN_AS_NODE=1 \
    "$DSH_APP/MacOS/DeepSeek Harness" test/desktop.test.mjs
  ```

- **Credentials**: DSH scrubs `*KEY*/*SECRET*/*TOKEN*` variables from stdio child environments, which does not affect PaperOrchestra because the backend reads keys from `paper-orchestra/.env`.
- `po_ui_snapshot` is reserved for the sidebar panel.

[All platforms](../README.md) · [Subscription mode](../../docs/SUBSCRIPTION.md) · [English details](docs/DETAIL.en.md) · [中文说明](docs/DETAIL.zh.md)
