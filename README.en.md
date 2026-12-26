# PaperOrchestra Studio

**English** · [简体中文](README.md) · [Download v1.8.0](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) · [Installation guide](docs/INSTALL.md#english-quick-guide)

PaperOrchestra Studio turns research ideas, experimental notes and figures into an editable LaTeX manuscript. Use the desktop Studio to choose a template, track a run, check citations and compile a PDF, or run the same Python pipeline from an agent or the command line. The project builds on Google Research’s open-source PaperOrchestra. [Upstream project](https://github.com/google-research/paper-orchestra)

[![GitHub Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?label=Release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

## 1.8.0 · Steadier and faster

- **Confirmations wait for your answer.** Earlier desktop versions deleted a project or stopped a run before you had answered. Please update the desktop app.
- **Stop means everything stops.** Stopping a run or quitting Studio ends every process it started. Quitting during a run asks first, and the run can be resumed later.
- **One bad draft no longer sinks a run.** A draft that fails to compile is rewritten. Plotting code runs in its own time-limited process, without API keys in its environment.
- **Long logs and large PDFs stay responsive.** Receiving 1,500 log lines takes 1.0 s of CPU instead of 11.5 s. Reading a 20 MB PDF takes 11 ms instead of 110 ms.

[Release notes](docs/releases/v1.8.0.md)

## Writing and recovery since 1.7

The desktop app lets you start a local draft before configuring a model. Choose a guided outline, a blank project or existing text files. Write side by side, focus on one page, or preview Markdown, equations and tables. The screenshot uses sample data.

![Drafting a research question beside a preview of an experimental table](docs/assets/writing-workspace-1.7.png)

- **Recover a paragraph.** Compare saved versions of both inputs. Restore just the log or just the idea without rolling back the other.
- **Review what goes to the model.** Local wording checks flag phrases to reconsider. Before generation, choose a writing style and inspect or omit stored preferences and memories for this run.
- **Pick up where you left off.** Follow a failure to its log line, read a PDF at fit width, save a copy or export an Overleaf archive. Resuming uses the previous input snapshot.

[Writing and recovery guide](docs/WRITING_1.7.en.md)

[Installers and plugins](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) · [Practice with sample fluorescence data](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Writing-Examples-v1.8.0.zip)

## Workspace map and analysis since 1.6

All seven bundles offer **42 model tools, 23 shared skills, 8 resources and 8 prompts**. Open PaperOrchestra in the DeepSeek Harness sidebar or call `po_open_workbench` in an MCP Apps host. Text-only clients can use the tools directly and export an offline HTML report.

![PaperOrchestra workspace map using sample data](docs/assets/studio-workspace-1.6.png)

- Search projects and references, compare runs, check readiness, review duplicate candidates and explore a term co-occurrence graph.
- Compare numbers, citation keys, review replies and tabular data with 13 new local analysis tools. No model call is required.
- Choose from 30 palettes inspired by [Particle HIVE](https://github.com/FelixJiashengFu/particle-rust), dock the inspector and search with `⌘K` or `Ctrl+K`. The DSH fix restores authenticated sidebar requests and tool navigation.

[1.6 guide](docs/STUDIO_PLUGINS_1.6.md) · [Seven-platform setup](plugins/README.md) · [DeepSeek Harness](plugins/dsh/README.md)

## New in v1.5.0

Desktop Studio can now import BibTeX, RIS and CSL-JSON in batches of up to 500 records. Preview duplicate DOIs, select a folder and commit the batch in one transaction. Export filtered records as RIS or CSL-JSON. The example below uses synthetic data.

![Local reference import preview with two selected records and one duplicate DOI](docs/screenshots/13-reference-exchange.png)

The seven agent bundles add five tools and six workflows. Try asking your agent to trace references and citing papers for 10.1162/qss_a_00023 and 10.3233/ds-190016, then list shared references separately from papers citing both. OpenCitations receives the seed DOIs. Optional OpenAlex metadata checks also send the shortlisted DOIs.

[Reference exchange](docs/REFERENCE_EXCHANGE.md) · [Evidence search](docs/EVIDENCE_SEARCH.md) · [Citation trails](docs/CITATION_TRAIL.md) · [Prose checks](docs/PROSE_LINT.md) · [Source cleanup](docs/SOURCE_CLEANUP.md) · [BagIt archives](docs/RESEARCH_BUNDLE.md) · [Science skills](docs/OPEN_SOURCE_TOOLS.md)

## From experimental notes to a draft

![Reviewing the writing style and excluded preferences before a run](docs/assets/writing-guide-choices-1.7.png)

1. **Prepare your materials.** Create a project, write or import both inputs and attach figures. The desktop writes `idea_sparse.md` and `experimental_log.md` into each run's snapshot. Choose a template, configure the model, review the preflight and confirm generation.
2. **Follow the run.** The pipeline outlines the paper, searches the literature, optionally generates plots, then drafts, reviews, refines and typesets it. Check the stage and logs in Studio or the browser workbench. The workbench’s Subscription Models page can switch the model or pause new calls.
3. **Review the outputs.** Use SyncTeX to check the LaTeX against its PDF, read the citation report for unresolved entries, and run the layout, double-blind and submission checks.

| File in the run directory | What to check |
| --- | --- |
| `final_paper.pdf` | The compiled manuscript |
| `content_refinement_workdir/final_refined_paper.tex` | The final LaTeX source |
| `citation_audit.md` and `citation_audit.json` | Matches between in-text citations and the bibliography, with verification status |
| `literature_agent_output/references_meta.json` | Literature sources, DOIs and links |
| `usage_report.json` | Calls and tokens by step and model, plus cost estimates where available |
| `pipeline_state.json` | Stage progress, failures and resume state |

To try the workflow, [install the source dependencies](#run-from-source-and-verify) and run the example below from `paper-orchestra/`. It uses the repository’s sample notes and local stand-ins for a signed-in subscription CLI and scholarly APIs. The harness prints the run directory containing the sample manuscript and reports. The PDF produced with `--latex stub` is a test artifact. With TeX installed, use `--latex real` to check typesetting. [Sample inputs](paper-orchestra/tests/e2e/fixtures) · [End-to-end harness](paper-orchestra/tests/e2e/run_e2e.py)

```bash
.venv/bin/python tests/e2e/run_e2e.py --scenarios subscription --latex stub
```

<details>
<summary>Show the first page of the sample draft</summary>

An offline run with real TeX produced a two-page draft with two embedded figures. All eight citations matched the fixture bibliography. The usage report recorded 39 simulated subscription calls. The manuscript and its experimental results use test data.

<img src="docs/screenshots/e2e-sample-draft.webp" alt="First page of the LaTeX-compiled sample with text, a method diagram, a results table and a bar chart" width="620">

</details>

<a id="quick-start"></a>

## Download and quickstart

**v1.8.0** includes Desktop **0.5.0**, the Python backend and the complete plugin set. Local drafting, preview and text history work with just the desktop app. [All release assets](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.8.0) · [Release notes](docs/releases/v1.8.0.md)

| Entry point | Requirements | Download |
| --- | --- | --- |
| Windows Studio | Windows 10/11 x64 | [Windows installer](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Studio_0.5.0_x64-setup.exe) |
| macOS Studio | macOS 11+, Apple Silicon and Intel | [Universal DMG](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Studio_0.5.0_universal.dmg) |
| Python backend | Python 3.11+, TeX for PDF compilation | [Backend and setup scripts](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Backend-v1.8.0.zip) |
| Browser workbench | Node.js 22+ | [Live Workbench ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-LiveWorkbench-v1.8.0.zip) |
| Claude Desktop extension | Claude Desktop | [MCPB bundle](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.mcpb) |
| Claude Cowork | Claude Desktop | [Cowork plugin](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0.plugin) |
| Claude Code sidebar | Requires the main Claude Code plugin | [Sidebar ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-pane-1.8.0.zip) |
| Writing practice | Fictional data, no model required | [Intake form and Markdown files](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/PaperOrchestra-Writing-Examples-v1.8.0.zip) |
| Checksums | SHA-256 | [SHA256SUMS.txt](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/SHA256SUMS.txt) |

### Desktop Studio and browser workbench

1. To generate a manuscript, install Python 3.11+ and a TeX distribution, then extract the backend ZIP. Run `bash setup-backend.sh` on macOS or `powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1` on Windows from the extracted directory.
2. Install and open Studio. In Environment, confirm the backend directory and Python interpreter. Configure an API key, a local model or a subscription as described below.
3. For browser monitoring, extract the Live Workbench ZIP and run `node server.mjs --open` from that folder. With Studio running, the browser reads projects and runs through the local bridge. To monitor subscription calls by themselves, open the Subscription Models page.

The v1.8.0 installers may require first-launch confirmation because they are unsigned or unnotarized. The installation guide covers that step and custom backend paths. The integration guide covers the workbench’s double-click launchers and terminal logs. [Installation guide](docs/INSTALL.md#english-quick-guide) · [Live Workbench and integrations](integrations/README.md)

### Agent plugins

Use these commands to add the repository’s plugin marketplace in Claude Code or Codex, then enable PaperOrchestra Studio in your host.

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio

# DeepSeek Harness (macOS Desktop)
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

Ask the agent to run `po_check_environment`, then give it your idea and experimental log paths, target template and model configuration. The plugin guide lists the bundles and commands for every host, the MCP tools, and Coder workspace deployment. [Claude Code, Antigravity, Codex, Qoder, WorkBuddy / CodeBuddy, Muse, DeepSeek Harness (DSH)](plugins/README.md)

**1.8.0 plugin downloads** [Claude Code](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-claude-code.zip) · [Antigravity](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-antigravity.zip) · [Codex](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-codex.zip) · [Qoder](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-qoder.zip) · [WorkBuddy / CodeBuddy](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-workbuddy.zip) · [Muse](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-muse.zip) · [DeepSeek Harness (DSH)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.8.0/paper-orchestra-studio-1.8.0-dsh.zip)

### Use a local subscription

Install and sign in to the official CLI for your provider, then set `PO_HOST_AGENT=auto` in the backend’s `.env`. To choose a host explicitly, use `claude-code`, `codex`, `antigravity`, `qoder`, `codebuddy` or `muse`. An agent can also find your installed CLIs and configure the host through `po_settings_and_setup`.

Model calls go through the signed-in CLI and count toward the account’s quota. Subscription mode passes textual figure descriptions, keeps the figures in the manuscript, and skips layout review based on page screenshots. Model and effort changes take effect on subsequent calls. [Subscription configuration, support and verification](docs/SUBSCRIPTION.md)

## How the workflow fits together

```mermaid
flowchart LR
    UI["Desktop Studio · Tauri / React"] --> CLI["Writing command line · Python"]
    MCP["Agent host · Python MCP"] --> CLI
    MCP --> DB["Projects and runs · SQLite"]
    UI --> DB
    WEB["Browser workbench · Node.js"] --> BRIDGE["Local desktop bridge"]
    BRIDGE --> UI
    CLI --> PLAN["Read materials and template → outline"]
    PLAN --> LIT["Search and screen the literature"]
    PLAN --> FIG["Read or generate figures"]
    LIT --> WRITE["Draft → review and refine → compile LaTeX"]
    FIG --> WRITE
    WRITE --> OUT["Manuscript · citation report · usage report"]
    PLAN -. Stage progress .-> STATE["Run directory · pipeline_state.json"]
    WRITE -. Stage progress .-> STATE
    CLI -. Per-step routing .-> MODEL["Model APIs · local models · subscription CLI"]
    WEB -. Subscription controls .-> SETTINGS["Local subscription settings and call history"]
    MODEL -. Subscription activity .-> SETTINGS
```

Studio and the plugins can read project and run records on the same machine. The workbench reads desktop status through the local bridge and uses shared files to read and control subscription calls. Manuscripts and reports live in local run directories. The selected model and literature services receive the inputs needed to process their respective steps. [Python entry point](paper-orchestra/paper_writing_cli.py) · [Desktop runner](paper-orchestra-desktop/src-tauri/src/runner.rs) · [Plugins and bridge](plugins/README.md)

## Interface and tools

![Browser workbench showing pipeline stages, logs and background jobs](docs/screenshots/09-live-workbench-overview.png)

| Run search and log filters | Subscription controls and call history |
| --- | --- |
| ![Run details with project and status search and log filters](docs/screenshots/10-live-workbench-runs.png) | ![Browser workbench showing subscription models and call history](docs/screenshots/11-live-workbench-models.png) |

<details>
<summary>Show release screenshots of the research, figure, literature and submission tools</summary>

![Research Studio with workflow outputs and a report preview](docs/screenshots/02-research-studio-artifacts.png)

| Figures and literature | Submission checks and configuration |
| --- | --- |
| ![Figure review bench with regional refinement controls](docs/screenshots/03-figure-review-bench.png) | ![Artifacts, citation audit and usage reports](docs/screenshots/05-artifacts-audit-usage.png) |
| ![Literature library with a citation graph](docs/screenshots/04-library-knowledge-graph.png) | ![Python environment, model providers and GPU hosts](docs/screenshots/06-settings-providers-gpu.png) |

</details>

The panels borrow Apple’s sidebar and toolbar grouping and Google Material’s icons and color roles. Keyboard navigation and focus indicators stay available throughout the workspace. Browser screenshots show demo data. [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) · [Swift-DocC-Render](https://github.com/swiftlang/swift-docc-render) · [Material Design Icons](https://github.com/google/material-design-icons) · [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)

| Area | What you can do |
| --- | --- |
| Studio navigation | Press `⌘K` on macOS or `Ctrl+K` on Windows to search projects, views and actions. Workspace edits save automatically, with visible save status. [Desktop Studio guide](paper-orchestra-desktop/README.md) |
| Run diagnostics | Find a run by project or status, filter the latest 100 log lines by text or severity, download the visible log, or copy the run directory. The workbench keeps LaTeX drafts for the current session when you switch files or views. [Live Workbench](integrations/README.md) |
| Writing and typesetting | Choose from 19 conference, journal, Chinese-language and mathematical modeling templates. Set models by task and navigate between LaTeX and PDF with SyncTeX. [Templates](paper-orchestra/templates/) · [Model configuration](paper-orchestra/docs/PROVIDERS_zh.md) |
| Literature and evidence | Search eight scholarly sources, build a library and citation graph, and optionally check DOI or retraction records and sync work with Zotero or Overleaf. [Literature and sync tools](plugins/README.md) |
| Research and figures | Run workflows for paper reading, literature review, topic discovery, reproduction, mathematical modeling and data analysis. Create or refine a selected region of a figure. [Desktop tools](paper-orchestra-desktop/README.md) |
| Revision and submission | Build reviewer response matrices, check length, abstracts and double-blind criteria, diagnose LaTeX logs, compare revisions with `latexdiff`, package for arXiv or optionally check proofs in Lean 4. [Submission and open-source tools](docs/OPEN_SOURCE_TOOLS.md) |
| Reading and export | Preview Markdown, KaTeX and Mermaid with section navigation. Export Word, PDF and HTML. [Desktop tools](paper-orchestra-desktop/README.md) |

## Run from source and verify

Use Python 3.11+ and Node.js. The browser workbench requires Node.js 22+, and the desktop frontend requires 22.13+. PDF compilation needs TeX. Running the native Studio from source also needs Rust and your platform’s Tauri build dependencies. These Bash commands start at the repository root. On Windows, the virtual environment interpreter is `.venv\Scripts\python.exe`. [Desktop build guide](paper-orchestra-desktop/README.md)

```bash
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp -n .env.example .env
.venv/bin/python paper_writing_cli.py --help
cd ..

# Run the desktop app from source
cd paper-orchestra-desktop
npm ci
npm run tauri dev
```

### Check inputs and resume runs

Run `--check-inputs` from `paper-orchestra/` to verify the materials, template and output paths. This check needs no model configuration and writes no files.

```bash
.venv/bin/python paper_writing_cli.py --check-inputs \
  --raw_materials_dir tests/e2e/fixtures \
  --latex_template_dir templates/cvpr2025
```

To resume an interrupted run, add `--resume --output_dir <original run directory>` to the original command. The pipeline validates stage outputs and input versions, keeps usable results and reruns the stages that require new outputs. Check `pipeline_state.json` for the failed stage and its error. Studio and the MCP plugin reuse the original run’s input snapshot and settings.

### Automated checks

Run each check from the repository root.

```bash
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests -v
(cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py)
python3 plugins/scripts/verify_platforms.py --strict
python3 -m unittest discover -s plugins/tests -v
(cd paper-orchestra-desktop && npm run build)
(cd paper-orchestra-desktop && npm test)
cargo test --manifest-path paper-orchestra-desktop/src-tauri/Cargo.toml
```

| Verification | Coverage |
| --- | --- |
| Python unit tests and offline end-to-end runs | Model routing, subscription adapters and manuscript and report contracts. End-to-end scenarios use model and scholarly-service fixtures, with a real compile by default when TeX is available. [Harness and scenarios](paper-orchestra/tests/e2e/run_e2e.py) |
| End-to-end source verification | Real TeX passed six offline scenarios covering legacy configuration, supplied figures, report write errors, custom providers, automatic routing and subscriptions, plus provider diagnostics. |
| Python regression CI | Backend tests and offline runs for legacy configuration, supplied figures and a custom provider. [CI workflow](.github/workflows/pipeline.yml) |
| Plugin parity and CI | Manifests, skills and MCP handshakes for seven hosts on Ubuntu, macOS and Windows. Installation and sign-in use the actual host. [CI workflow](.github/workflows/plugin-parity.yml) |
| Published subscription run | The v1.3.0 release notes document a Windows Antigravity run that produced a nine-page test manuscript and switched models mid-run. The verification notes record the status of other hosts. [v1.3.0 release notes](docs/releases/v1.3.0.md) |

## Documentation and license

| Guide | What it covers |
| --- | --- |
| [Installation](docs/INSTALL.md#english-quick-guide) | Downloads, first launch and backend paths |
| [Subscriptions](docs/SUBSCRIPTION.md#english-summary) · [Live Workbench](integrations/README.md) | Model and effort controls, pausing new calls and launching the browser |
| [Python backend](paper-orchestra/README.md) · [Desktop Studio](paper-orchestra-desktop/README.md) | CLI usage, Studio tasks and building from source |
| [Agent plugins](plugins/README.md) · [Open-source toolbox](docs/OPEN_SOURCE_TOOLS.md) | MCP interfaces, submission checks and optional dependencies |
| [Release notes](docs/releases/) · [Backend changelog](paper-orchestra/CHANGELOG_zh.md) | Published releases and extensions to the upstream project |

This project is published under Apache License 2.0. Thanks to Google Research PaperOrchestra, Lattice, Nature-Paper-Skills and the original LaTeX template authors. [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
