# PaperOrchestra Studio Plugins (Claude Code · Antigravity · Codex · Qoder · WorkBuddy · Muse · DSH)

Seven agent platforms, one feature set. Every bundle is generated from `plugins/shared/` and ships the same **zero-dependency Python MCP server** (`shared/mcp_server/paper_orchestra_mcp.py`, v1.8.0, **42 model-visible tools + 1 app-only snapshot tool**, **8 resources** including 2 SEP-1865 MCP Apps, **8 prompts**), the same **Studio desktop bridge server** (71 tools, Node), and the same **23 shared workflow skills**.

## Steadier tools in 1.8

The server answers while a slow tool is still running, and cancelling a tool ends the processes it started. Compiles of one folder, changes to one figure and Overleaf syncs take turns. Partial saves keep the fields you did not send. `po_list_templates` returns short entries by default: pass `name` or `full` for the style guides. The server runs on Python 3.9 and later.

## Safer writing in 1.7

[Release downloads](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) include all seven host ZIPs, the [Cowork plugin](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.plugin), [Claude Desktop MCPB](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.mcpb) and the optional [Claude Code sidebar](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-pane-1.8.0.zip). Use the sidebar with its matching main plugin. It checks wording in local manuscripts and counts active jobs without double-counting their runs.

The embedded workbench keeps unsaved project edits in the open session. It saves only changed fields, marks clipped text read-only and can load the original before editing. Switching projects also switches the linked run, log and output directory. The desktop version history includes text replaced by this plugin. Save before closing the host. [Writing guide](../docs/WRITING_1.7.en.md)

## Workspace and review tools in 1.6

[Open the guide](../docs/STUDIO_PLUGINS_1.6.md) for the project map, 30 themes, keyboard search, the 13 new read-only analysis tools and the offline report. For an MCP Apps client, open `po_open_workbench` with `{"tab":"insights"}`. For DeepSeek Harness use **PaperOrchestra → 分析台**. Text-only clients can use all 42 model tools directly.

In v1.5.1, DeepSeek Harness (`dsh`) joins as the 7th official platform with strict Cordis service injection, synchronous schema loading, left-sidebar Workbench & Tool Tree UI panel, default `toolLoading: "on-demand"` on DSH `0.3.0+`, and `/po-status`.

In v1.5.0, the [research toolkit](../docs/OPEN_SOURCE_TOOLS.md) adds citation tracing, local passage retrieval, manuscript checks, copy-only cleanup, BagIt archives and offline discovery of 18 external science skills.

Since v1.4.0, background jobs keep their exit status when an agent session closes. Project runs save their model and template settings for resume in Studio or through MCP. Windows plugins look for the Studio database under `%LOCALAPPDATA%`.

## Seven-Platform Parity

| Platform (`key`) | Bundle | Manifest | MCP registration | Skills | Auditor subagent | Marketplace file (repo root) |
| --- | --- | --- | --- | --- | --- | --- |
| **Claude Code** (`claude-code`, Claude Desktop Cowork) | `plugins/claude-desktop/cowork-plugin/` | `.claude-plugin/plugin.json` | `.mcp.json` (`${CLAUDE_PLUGIN_ROOT}`) | 23 | agent | `.claude-plugin/marketplace.json` |
| **Google Antigravity** (`antigravity`) | `plugins/antigravity/` | `plugin.json` | `mcp_config.json` (`${PLUGIN_ROOT}`) | 23 | agent | (install by path) |
| **OpenAI Codex** (`codex`) | `plugins/codex/` | `.codex-plugin/plugin.json` | `.mcp.json` (relative `cwd`) | 23 | as skill `po-submission-auditor` | `.agents/plugins/marketplace.json` |
| **Qoder** (`qoder`) | `integrations/qoder-plugin/` | `.qoder-plugin/plugin.json` | `.mcp.json` (`${QODER_PLUGIN_ROOT}`) | 23 | agent | (install by path or zip) |
| **WorkBuddy / CodeBuddy** (`workbuddy`) | `plugins/workbuddy/` | `.codebuddy-plugin/plugin.json` | `.mcp.json` (`${CODEBUDDY_PLUGIN_ROOT}`) | 23 | agent | `.codebuddy-plugin/marketplace.json` |
| **Meta Muse** (`muse`, Muse Code) | `plugins/muse/` | `.muse-plugin/plugin.json` | in the manifest (`capabilities.mcpServers`, argv; Python server via `server/muse_launcher.py`) | 23 + `po-muse-host` | as skill `po-submission-auditor` | (install by path: `muse plugins install`) |
| **DeepSeek Harness** (`dsh`, Desktop / Web / TUI) | `plugins/dsh/` | `package.json` + `cordis.patch.yml` | `lib/index.js` (`dsh-mcp-manager` / `dsh-mcp-client`, `on-demand` by default) + `lib/client.js` (left-sidebar Workbench & Tool Tree) | 23 (via `skills.registerProvider`) | as skill `po-submission-auditor` | [Desktop installation](dsh/README.md#install) |

**DeepSeek Harness edition (`plugins/dsh/`):** ships as a zero-dependency Cordis plugin (`dsh-paper-orchestra-studio`) with a native left-sidebar **PaperOrchestra** Workbench & Tool Tree panel, `toolLoading: "on-demand"` enabled by default on DSH 0.3+, 15-minute tool call timeouts, GUI-safe Python/Node path probing, bilingual plugin metadata (`locale/zh.json`, `locale/en.json`), and a `/po-status` diagnostic command. Details: [`plugins/dsh/README.md`](dsh/README.md).

**Muse edition: its own allowance, no other LLM API.** The Muse bundle starts the same server with `PO_HOST_AGENT=muse`. Every backend LLM step then runs as a headless `muse exec` call on the user's own Muse sign-in; provider keys in `.env` are ignored, other providers' model names are served by Muse, and model-based web search and image generation are off. Nothing changes for the other platforms (the verifier checks that host-agent mode is off there). Details and settings: [`plugins/muse/README.md`](muse/README.md).

**Claude Code sidebar pane (`/po-pane`)** lives in `plugins/claude-code-pane/`. It is a Claude Code mod that draws a live panel from the shared server's tools; other hosts have no pane extension point and use the same tools plus the MCP Apps workbench instead. The verifier checks that every tool the pane calls still exists.

**Coder (coder.com) workspaces** have no plugin format of their own: they run Claude Code or Codex remotely. `plugins/coder/` holds a workspace install script and a template snippet that load the same bundles there; the verifier checks that recipe too.

Shared guardrails are delivered once at MCP `initialize` via `SERVER_INSTRUCTIONS` in `plugins/shared/mcp_server/paper_orchestra_mcp.py`, eliminating redundant `AGENTS.md` copies across platform bundles.

### Verify all platforms

```bash
python3 plugins/scripts/verify_platforms.py          # live parity checks: manifests, files, skills, agents, marketplaces, MCP handshakes
python3 -m unittest discover -s plugins/tests -v     # unit + parity + hardening tests (also run in CI: .github/workflows/plugin-parity.yml)
```

The check starts both MCP servers of every bundle the way the host would (placeholders resolved to the bundle folder) and compares the reported tools, resources, prompts and UI payloads with the shared source. It does not prove that a given host application loads the bundle; after installing, ask the agent to call `po_check_environment` as a smoke test.

### Change something once, ship it seven times

```bash
# edit plugins/shared/{mcp_server,skills,agents,ui_src} ...
(cd plugins/shared/ui_src && npm ci && npm run build)  # when editing MCP Apps
python3 plugins/scripts/sync_platforms.py            # copy into all seven bundles (never deletes)
python3 plugins/scripts/install.py --platform all    # build per-platform zips in plugins/dist/ and print install steps
```

### Workflow skills (shared across all seven platforms)

The 1.6 workflows are `po-workspace-triage`, `po-library-curation`, `po-revision-comparison` and `po-table-quality`.

New in v1.5.0 are po-citation-trail, po-evidence-search, po-prose-lint, po-source-cleanup, po-research-bundle and po-science-skills. They complement the existing workflows.

`po-paper-pipeline`, `po-research-studio`, `po-figure-studio`, `po-literature-graph`, `po-submission-latex`, `po-compute-memory`, `paper-orchestra-studio` (desktop bridge), `po-reviewer-response`, `po-venue-preflight`, `po-claim-evidence-audit`, `po-talk-poster`, `po-submission-auditor`, and `po-subscription-mode` (plus `po-muse-host` on Muse).

## Bundle Formats (incl. Claude Desktop Extension and Chat config)

| Platform | Bundle Format | Location | Included Components |
| --- | --- | --- | --- |
| **Antigravity** | `plugin.json` + `mcp_config.json` + MCP Apps | `plugins/antigravity/` | 42 MCP Tools + `ui://` Workbench & Tool Tree (`aux_pane` / `global`), 8 Resources, 8 Prompts, 23 shared skills, Subagent, SVG Logo |
| **Claude Desktop Cowork / Code** | `.claude-plugin/plugin.json` + `.mcp.json` (`.plugin` zip) | `plugins/claude-desktop/cowork-plugin/` & `dist/paper-orchestra-studio.plugin` | 42 MCP Tools, 8 Resources, 8 Prompts, 23 shared skills, `paper-orchestra-auditor` Subagent |
| **Claude Desktop Extension** | MCPB `manifest_version: "0.3"` (`.mcpb` zip) | `plugins/claude-desktop/desktop-extension/` & `dist/paper-orchestra-studio.mcpb` | One-click GUI-configurable MCP extension (`user_config` overrides) |
| **Claude Desktop Chat** | `claude_desktop_config.json` | `plugins/claude-desktop/scripts/install-claude-desktop.sh` | Safe atomic registration on internal disk (`~/.local/share/paper-orchestra-studio-plugin/`) |
| **Qoder Desktop** *(companion)* | `.qoder-plugin/plugin.json` + `.mcp.json` | `integrations/qoder-plugin/` | Bridge-powered Qoder Desktop plugin (`mcp/server.mjs`) & 23 shared skills |

## Shared MCP Tool Groups (Source of Truth: `paper_orchestra_mcp.py` & `po_open_tool_tree`)

Tool descriptions and parameter schemas live in [`plugins/shared/mcp_server/paper_orchestra_mcp.py`](shared/mcp_server/paper_orchestra_mcp.py) and are exposed at runtime via MCP `tools/list` and `po_open_tool_tree`:
- **Environment & Projects**: `po_check_environment`, `po_check_providers`, `po_list_templates`, `po_parse_intake_form`, `po_projects`, `po_settings_and_setup`
- **Pipeline, SOPs & Compute**: `po_start_paper_run`, `po_job_manage`, `po_inspect_run`, `po_data_analysis`, `po_run_sop`, `po_custom_skills`, `po_compute_and_memory`
- **Figures, Literature & LaTeX**: `po_figure_studio`, `po_literature_library`, `po_latex_copilot`, `po_latex_workbench`
- **Research toolkit** · po_citation_trail, po_evidence_search, po_source_cleanup, po_prose_lint, po_research_bundle and po_custom_skills(action="discover")
- **Audits, Sync & Export**: `po_submission_audit`, `po_revision_toolkit`, `po_reference_sync`, `po_export_document`
- **Interactive UI & Desktop Bridge**: `po_studio_bridge`, `po_open_workbench`, `po_open_tool_tree` (+ app-only `po_ui_snapshot`)

## Subscription mode (no API key)

Every bundle can run the backend on the plan the user already pays for. `PO_HOST_AGENT=auto` in `paper-orchestra/.env` (or `po_settings_and_setup(action="set_host_agent", host_agent="auto")`) turns each backend LLM call into one headless run of the official CLI on the user's machine: `claude -p`, `codex exec`, `agy -p`, `qodercli -p`, `codebuddy -p` or `muse exec`. The server reads which platform a bundle is for from its manifest folder and passes it to the backend as `PO_HOST_PLATFORM`, so `auto` picks that platform's own CLI first. The five original bundles ship with the mode off (the verifier checks this); the Muse bundle ships with it on.

Personal use on the user's own machine and account only. Details, tunables and what has been verified: [docs/SUBSCRIPTION.md](../docs/SUBSCRIPTION.md).

## Rebuild Archives

```bash
python3 plugins/claude-desktop/scripts/build-packages.py
```
