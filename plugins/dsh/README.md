# PaperOrchestra Studio for DeepSeek Harness (DSH)

Native DeepSeek Harness (`dsh`) bundle for **PaperOrchestra Studio v1.7.0**.

In the DSH sidebar, open **PaperOrchestra → 分析台**. Use `⌘K` or `Ctrl+K` to find a project or tool. In a text-only host, request `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html` to view the project map offline.

## What It Includes

- **Left-Sidebar Workbench & Tool Tree Panel**: registers a **PaperOrchestra** entry directly in DSH's left sidebar (`sidebar.panellist` + `main`), embedding the interactive `workbench.html` and `tool-tree.html` UIs over a local `ctx.webServer` MCP JSON-RPC bridge.
- **`paper_orchestra`** (zero-dependency Python stdio MCP server): 42 model-visible tools (`po_*`) and 8 resources covering end-to-end paper generation, 8-source literature search, citation trails, local evidence retrieval, prose lint, LaTeX workbench, and submission audits.
- **`paper_orchestra_bridge`** (optional Node stdio MCP server): 71 tools communicating with a running `PaperOrchestra Studio` desktop application.
- **23 Bundled `po-*` Skills**: registered directly into DSH's `skills` registry via `registerProvider()` (zero external runtime package dependencies).
- **DSH Native Ergonomics**:
  - Zero brittle static `@deepseek-ai/*` runtime imports — loads cleanly in DSH Desktop `0.3.0+` and plain Node.
  - `toolLoading: "on-demand"` by default (`mcp__paper_orchestra__load_tools` / `mcp__paper_orchestra_bridge__load_tools` on DSH `0.3.0+`), keeping context usage minimal.
  - 15-minute default `toolCallTimeoutMinutes` so long literature/LaTeX/export calls do not hit DSH's 60s default timeout.
  - Automatic GUI `PATH`-independent resolution for Python (`~/.local/share/paper-orchestra-studio-plugin/.venv`, macOS Framework, Homebrew, Windows installs) and Node.js.
  - `/po-status` slash command to inspect resolved binaries, script paths, bundled skill count, sidebar UI state, and live `mcpManager` connection status.

## Install

### From GitHub (DSH Desktop `0.3.0+` / CLI)

In DSH Desktop, open **Plugins** and install from `github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh`. If you use the command line, use the CLI bundled with Desktop. A separate npm installation of `dsh` may refuse to manage the desktop profile. On macOS the bundled command is

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

*(Note: when installing manually inside `~/.dsh/profiles/desktop`, ensure `"dsh-paper-orchestra-studio"` is listed under `dsh.profile.bundles` in `package.json`, or use DSH Desktop's Plugins UI which handles both automatically.)*

### Local Development Install

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "link:/absolute/path/to/paper-orchestra-studio/plugins/dsh"
```

## Smoke Test

After restarting or reloading DSH:

1. Click **PaperOrchestra** in DSH's **left sidebar**. Check that the Workbench shows your projects, open the Tool Tree and return to the Workbench from a tool card.
2. Run `/po-status` in chat to verify Python, Node, bundled skills (`23`), sidebar panel state, and `mcpManager` status.
3. Ask the assistant to run `po_check_environment` (loaded via `mcp__paper_orchestra__load_tools` when `on-demand` is active).

If the panel shows a blank HTTP 400 on DSH 0.3 while both MCP servers are connected, check the installed copy of `lib/index.js`. The WebServer supplies an authenticated owner as the third handler argument. Builds that call `connection.admit(req)` again can fail inside Cordis. Install a build with the owner check and restart Desktop to reload the host plugin. Keep host authentication enabled.

## Configuration Options

| Field | Default | Purpose |
| --- | --- | --- |
| `python` | `"auto"` | Python interpreter path (`"auto"`, `"python3"`, or explicit path) |
| `node` | `"auto"` | Node.js interpreter path (`"auto"`, `"node"`, or explicit path) |
| `toolLoading` | `"on-demand"` | `"on-demand"` or `"eager"` |
| `enableSidebarPanel` | `true` | Mount left-sidebar interactive Workbench & Tool Tree panel routes |
| `enableDesktopBridge` | `true` | Mount `paper_orchestra_bridge` (71 desktop app tools) |
| `enableSkills` | `true` | Register all 23 bundled `po-*` skills |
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
- **Chat vs Sidebar UI**: `po_ui_snapshot` is reserved for the embedded left-sidebar Workbench/Tool Tree UI (`po_*` chat calls should use normal model tools).
