# PaperOrchestra Studio for DeepSeek Harness (DSH)

Native DeepSeek Harness (`dsh`) bundle for **PaperOrchestra Studio v1.5.0**.

## What It Includes

- **`paper_orchestra`** (zero-dependency Python stdio MCP server): 29 model-visible tools (`po_*`) and 6 resources covering end-to-end paper generation, 8-source literature search, citation trails, local evidence retrieval, prose lint, LaTeX workbench, and submission audits.
- **`paper_orchestra_bridge`** (optional Node stdio MCP server): 71 tools communicating with a running `PaperOrchestra Studio` desktop application.
- **19 Bundled `po-*` Skills**: registered automatically via `@deepseek-ai/dsh-skill-filesystem`.
- **DSH Native Ergonomics**:
  - `toolLoading: "on-demand"` by default (`mcp__paper_orchestra__load_tools` / `mcp__paper_orchestra_bridge__load_tools` on DSH `0.3.0+`), keeping context usage minimal.
  - 15-minute default `toolCallTimeoutMinutes` so long literature/LaTeX/export calls do not hit DSH's 60s default timeout.
  - Automatic GUI `PATH`-independent resolution for Python (`~/.local/share/paper-orchestra-studio-plugin/.venv`, macOS Framework, Homebrew, Windows installs) and Node.js.
  - `/po-status` slash command to inspect resolved binaries, script paths, bundled skill count, and live `mcpManager` connection status.

## Install

### From GitHub (DSH Desktop `0.3.0+` / CLI)

In DSH Desktop **Plugins → Install from URL / Git**, or via the DSH profile directory using DSH's package manager:

```bash
# Install directly from the repository subdirectory
dsh plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

*(Note: when installing manually inside `~/.dsh/profiles/desktop`, ensure `"dsh-paper-orchestra-studio"` is listed under `dsh.profile.bundles` in `package.json`, or use DSH Desktop's Plugins UI which handles both automatically.)*

### Local Development Install

```bash
dsh plugin --profile desktop add "link:/path/to/paper-orchestra-studio/plugins/dsh"
```

## Smoke Test

After restarting or reloading DSH:

1. Run `/po-status` in chat to verify Python, Node, bundled skills (`19`), and `mcpManager` status.
2. Ask the assistant to run `po_check_environment` (loaded via `mcp__paper_orchestra__load_tools` when `on-demand` is active).

## Configuration Options

| Field | Default | Purpose |
| --- | --- | --- |
| `python` | `"auto"` | Python interpreter path (`"auto"`, `"python3"`, or explicit path) |
| `node` | `"auto"` | Node.js interpreter path (`"auto"`, `"node"`, or explicit path) |
| `toolLoading` | `"on-demand"` | `"on-demand"` or `"eager"` |
| `enableDesktopBridge` | `true` | Mount `paper_orchestra_bridge` (71 desktop app tools) |
| `enableSkills` | `true` | Register all 19 bundled `po-*` skills |
| `toolCallTimeoutMinutes` | `15` | Timeout per MCP tool call in minutes (`1`–`120`) |
| `startupTimeoutSeconds` | `30` | Stdio MCP server startup timeout in seconds (`5`–`120`) |
| `repoDir` | `""` | Override `PAPER_ORCHESTRA_REPO` |
| `pluginDataDir` | `""` | Override `PAPER_ORCHESTRA_PLUGIN_DATA` |
| `outputRoot` | `""` | Override `PAPER_ORCHESTRA_OUTPUT_ROOT` |
| `studioApp` | `""` | Override `PAPER_ORCHESTRA_STUDIO_APP` |
| `studioDataDir` | `""` | Override `PAPER_ORCHESTRA_STUDIO_DATA_DIR` |
| `hostAgent` | `""` | Optional `PO_HOST_AGENT` override (`""` uses `.env`) |

## Known Boundaries in DSH

- **No inline `ui://` MCP Apps**: DSH does not render SEP-1865 `ui://` panels inline (`po_ui_snapshot` is excluded from model guidance). Use `PaperOrchestra Studio` Desktop or `integrations/live-workbench` when you need visual SyncTeX or circle-figure editing.
- **Credentials**: DSH scrubs `*KEY*/*SECRET*/*TOKEN*` variables from stdio child environments, which does not affect PaperOrchestra because the backend reads keys from `paper-orchestra/.env`.
