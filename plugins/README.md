# PaperOrchestra Studio plugins

Seven agent platforms, one feature set. Every bundle is generated from `plugins/shared/` and contains the same parts:

- **Tool server** (`paper_orchestra_mcp.py`): 42 tools, 8 resources and 8 prompts, plus 1 tool used only by the embedded interface. Python 3.9+, no packages to install.
- **Studio bridge** (Node.js 20+): 71 tools that control a running Studio desktop app.
- **23 shared workflow skills**, and an auditor subagent where the platform supports one.

[Download](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) · [Subscription mode](../docs/SUBSCRIPTION.md) · [中文首页](../README.md)

## Install

| Platform (key) | How to install |
| --- | --- |
| **Claude Code** (`claude-code`) | `claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio`, then `claude plugin install paper-orchestra-studio@paper-orchestra-studio` |
| **Claude Desktop** | Open the `.mcpb` extension, or upload the `.plugin` file for Cowork. [Details](claude-desktop/cowork-plugin/README.md) |
| **OpenAI Codex** (`codex`) | `codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio`, then enable it in the Plugins view. [Details](codex/README.md) |
| **Google Antigravity** (`antigravity`) | From a clone: `python3 plugins/scripts/install.py --platform antigravity --apply`. [Details](antigravity/README.md) |
| **Qoder** (`qoder`) | Install the `-qoder.zip` package as a local plugin. [Details](../integrations/qoder-plugin/README.md) |
| **WorkBuddy / CodeBuddy** (`workbuddy`) | Add this repository as a marketplace, then install the plugin. [Details](workbuddy/README.md) |
| **Meta Muse** (`muse`) | `muse plugins install plugins/muse --scope user`, then `muse plugins approve paper-orchestra-studio`. [Details](muse/README.md) |
| **DeepSeek Harness** (`dsh`) | Install `github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh` in the Plugins view. [Details](dsh/README.md) |
| **Claude Code sidebar** | `claude plugin install paper-orchestra-pane@paper-orchestra-studio`, next to the main plugin. [Details](claude-code-pane/README.md) |
| **Coder workspaces** | Run the install script in the workspace. [Details](coder/README.md) |

Generating papers also needs the Python backend, and PDFs need TeX. See the [installation guide](../docs/INSTALL.md).

**Check it.** Ask the agent to call `po_check_environment`. It reports the backend folder, Python, TeX, models and templates it found.

**Update it.** Replace the whole bundle, not single files, then restart the host. A server that is already running keeps the old version.

## Tools

| Group | Tools |
| --- | --- |
| Environment and projects | `po_check_environment`, `po_check_providers`, `po_settings_and_setup`, `po_list_templates`, `po_projects`, `po_parse_intake_form` |
| Paper runs and workflows | `po_start_paper_run`, `po_job_manage`, `po_inspect_run`, `po_run_sop`, `po_data_analysis`, `po_custom_skills` |
| Literature and evidence | `po_literature_library`, `po_citation_trail`, `po_evidence_search`, `po_reference_sync` |
| Figures and LaTeX | `po_figure_studio`, `po_latex_workbench`, `po_latex_copilot` |
| Revision and submission | `po_submission_audit`, `po_revision_toolkit`, `po_prose_lint`, `po_source_cleanup`, `po_research_bundle`, `po_export_document` |
| Local analysis, no model calls | `po_workspace_overview`, `po_workspace_search`, `po_project_readiness`, `po_run_compare`, `po_library_audit`, `po_library_network`, `po_reading_queue`, `po_manuscript_outline`, `po_citation_crosscheck`, `po_revision_diff`, `po_numeric_changes`, `po_table_profile`, `po_review_matrix` |
| Memory, compute and interface | `po_compute_and_memory`, `po_studio_bridge`, `po_open_workbench`, `po_open_tool_tree` |

`po_open_tool_tree` shows every action with its parameters. The full schemas are in [`paper_orchestra_mcp.py`](shared/mcp_server/paper_orchestra_mcp.py).

Good to know:

- Long tools return a `job_id`. Follow it with `po_job_manage`. Jobs keep running, and keep their result, when the agent session closes.
- The server answers other calls while a slow tool runs. Cancelling a call ends the processes it started. Compiles of one folder, changes to one figure, exports and Overleaf syncs take turns.
- Saving some fields of a record leaves the others alone. LaTeX saves need the `mtimeMs` from the last read, so they cannot overwrite someone else's change.
- `po_list_templates` returns short entries. Pass `name` for one template in full, or `full` for all of them.

## Skills

| Stage | Skills |
| --- | --- |
| Plan and write | `po-paper-pipeline`, `po-research-studio`, `po-figure-studio`, `po-workspace-triage`, `paper-orchestra-studio` |
| Literature and evidence | `po-literature-graph`, `po-library-curation`, `po-citation-trail`, `po-evidence-search`, `po-claim-evidence-audit` |
| Revise and submit | `po-submission-latex`, `po-venue-preflight`, `po-submission-auditor`, `po-reviewer-response`, `po-revision-comparison`, `po-prose-lint`, `po-source-cleanup`, `po-talk-poster` |
| Data, setup and other skills | `po-table-quality`, `po-research-bundle`, `po-compute-memory`, `po-subscription-mode`, `po-science-skills` |

The Muse bundle adds `po-muse-host`.

## Embedded interface

Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`. In DeepSeek Harness, open **PaperOrchestra → 分析台** in the sidebar.

Edits stay in the open session until you save, so save before closing the host. Text that was shortened for display is read-only until you load the original. [Workspace guide](../docs/STUDIO_PLUGINS_1.6.md)

## Use a subscription instead of an API key

Set `PO_HOST_AGENT=auto` in `paper-orchestra/.env`, or ask the agent to call `po_settings_and_setup` with `action=set_host_agent`. Each model call of the backend then becomes one headless run of an official CLI you are signed in to: `claude -p`, `codex exec`, `agy -p`, `qodercli -p`, `codebuddy -p` or `muse exec`. `auto` prefers the CLI of the platform you are in.

The mode is off by default, except in the Muse bundle. It is for your own account on your own machine. [Details and what has been verified](../docs/SUBSCRIPTION.md)

## What is in each bundle

| Platform | Folder | Manifest | MCP registration | Auditor | Marketplace file |
| --- | --- | --- | --- | --- | --- |
| Claude Code, Cowork | `plugins/claude-desktop/cowork-plugin/` | `.claude-plugin/plugin.json` | `.mcp.json` | subagent | `.claude-plugin/marketplace.json` |
| Claude Desktop extension | `plugins/claude-desktop/desktop-extension/` | `manifest.json` (MCPB 0.3) | in the manifest | – | – |
| Antigravity | `plugins/antigravity/` | `plugin.json` | `mcp_config.json` | subagent | – |
| Codex | `plugins/codex/` | `.codex-plugin/plugin.json` | `.mcp.json` | skill | `.agents/plugins/marketplace.json` |
| Qoder | `integrations/qoder-plugin/` | `.qoder-plugin/plugin.json` | `.mcp.json` | subagent | – |
| WorkBuddy / CodeBuddy | `plugins/workbuddy/` | `.codebuddy-plugin/plugin.json` | `.mcp.json` | subagent | `.codebuddy-plugin/marketplace.json` |
| Muse | `plugins/muse/` | `.muse-plugin/plugin.json` | in the manifest | skill | – |
| DeepSeek Harness | `plugins/dsh/` | `package.json`, `cordis.patch.yml` | `lib/index.js` | skill | – |

Where a platform has no subagents, the auditor ships as the `po-submission-auditor` skill.

## Development

Change the shared source, then copy it into all seven bundles:

```bash
# edit plugins/shared/mcp_server, skills, agents or ui_src, then:
(cd plugins/shared/ui_src && npm ci && npm run build)  # only after changing ui_src
python3 plugins/scripts/sync_platforms.py              # copies into every bundle, never deletes
python3 plugins/scripts/verify_platforms.py --strict   # manifests, skills and live MCP handshakes
python3 -m unittest discover -s plugins/tests
```

Build the packages:

```bash
python3 plugins/scripts/install.py --platform all              # seven zips in plugins/dist/
python3 plugins/claude-desktop/scripts/build-packages.py       # .plugin and .mcpb
```

The verifier starts both servers of every bundle the way its host would and compares them with the shared source. It cannot show that a host application loads the bundle, so finish with `po_check_environment` in the host itself.
