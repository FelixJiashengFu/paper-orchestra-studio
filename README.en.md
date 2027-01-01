# PaperOrchestra Studio

**English** · [简体中文](README.md) · [Download v1.9.0](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.9.0) · [Installation guide](docs/INSTALL.md#english-quick-guide)

<a href="https://github.com/FelixJiashengFu/paper-orchestra-studio#start-of-content" title="Open the repository and select Star at the top right"><img src=".github/star.svg" width="192" height="36" alt="Star on GitHub · paper-orchestra-studio"></a>

Turn research ideas, experimental notes and figures into a LaTeX paper you can keep editing. Write and follow progress in the desktop app, or run the same pipeline from Claude Code, Codex and other agents, or from the command line. The project builds on Google Research’s open-source [PaperOrchestra](https://github.com/google-research/paper-orchestra).

[![Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?label=Release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Desktop app](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/desktop.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/desktop.yml)
[![Paper pipeline](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/pipeline.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/pipeline.yml)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg?branch=main)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

![Workspace: the research idea on the left, a preview of the experimental table on the right](docs/screenshots/desktop-workspace.webp)

<sub>Screenshots on this page use fictional sample data. The desktop interface is in Chinese.</sub>

## What it does

| Step | Features |
| --- | --- |
| Prepare materials | Write the idea and the experimental log side by side, with autosave and version history. No model needed. |
| Draft the paper | Outline, literature search, plots, sections, simulated review, refinement and PDF. Interrupted runs can be resumed. |
| Literature | Eight scholarly sources, DOI and PDF import, knowledge graph, batch BibTeX, RIS and CSL-JSON import. The plugins can also sync Zotero and Overleaf. |
| Figures | Plot data, draw vector diagrams, select a region and change only that part. Every version is kept. |
| Checks | Audit each citation, track model usage and estimated cost, check double-blind rules, page limits and the arXiv package. |
| Research workshop | Paper reading, literature review, topic ideation, data analysis, reproduction and mathematical modeling. |

It ships 19 templates: CVPR, ICLR, NeurIPS, ICML, AAAI, ACL, IEEE, ACM, the Nature family, ACS, RSC, AIP, Elsevier, Chinese journals and modeling contests. [All templates](paper-orchestra/templates/)

The result is a draft. Check every number, citation and conclusion yourself before submitting.

## New in 1.9.0

- **Keep edits during a file switch.** If you type while another file loads, Studio keeps the current source open. Saves and restores check the file contents, even when two edits have the same timestamp.
- **Resume with usage intact.** See previous and new calls, failures and tokens separately. Concurrent papers keep separate totals.
- **Jump to a page.** Type a page number and press Enter. Return from a report to the same page. Figures, logs and source files load on demand.
- **Revise the right figure.** Preview or restore past versions. Studio checks the active version before applying an edit.

[Full release notes](docs/releases/v1.9.0.md#english) · [Earlier versions](docs/releases/)

<a id="quick-start"></a>

## Download and install

The desktop app is enough for local writing, preview and version history. To generate papers, add the Python backend.

| Entry point | Requirements | Download |
| --- | --- | --- |
| Windows desktop 0.6.0 | Windows 10/11 x64 | [Installer](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Studio_0.6.0_x64-setup.exe) |
| macOS desktop 0.6.0 | macOS 11+, Apple silicon and Intel | [Universal DMG](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Studio_0.6.0_universal.dmg) |
| Python backend | Python 3.11+, TeX to compile PDFs | [Backend and setup scripts](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Backend-v1.9.0.zip) |
| Browser workbench | Node.js 22+ | [Live Workbench ZIP](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-LiveWorkbench-v1.9.0.zip) |
| Writing practice | Fictional spectra, no model needed | [Intake form and two Markdown files](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/PaperOrchestra-Writing-Examples-v1.9.0.zip) |
| Checksums | SHA-256 | [SHA256SUMS.txt](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/SHA256SUMS.txt) |

Agent plugins are listed [below](#agent-plugins).

1. **Install the desktop app.** The installers are not code-signed and the macOS build is not notarized, so the system warns on first launch. Verify the checksum, then follow the [installation guide](docs/INSTALL.md#english-quick-guide).
2. **Install the backend.** Extract the backend ZIP and run `bash setup-backend.sh` (macOS) or `powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1` (Windows) in that folder. It installs to `paper-orchestra` in your home folder.
3. **Connect them.** In Studio open 环境与算力 (Environment), check the backend folder and Python interpreter, then choose a model source: an API key, a local service such as Ollama, or [a subscription you already have](#use-a-subscription-you-already-have).

To upgrade, download the new version and run it again. The backend keeps its `.env`, keys and `.venv`. Upgrade the desktop app, backend and plugins together.

## Write your first paper

1. **Prepare.** Create a project from an outline, a blank page or existing files. Write the idea and the experimental log, attach figures if you have them, and choose a template.
2. **Check.** Click 检查并生成 (Check and generate). It checks the materials, template, backend, TeX and model settings on your machine, and shows which saved preferences and memories would go to the model so you can leave them out.
3. **Generate.** A full run makes dozens of model calls and usually takes tens of minutes. Follow the stage and cost under 运行与日志 (Runs and logs). You can stop at any time and resume later.
4. **Review.** Under 成果与 PDF (Results and PDF), read the draft, edit the LaTeX next to its PDF, go through the citation audit, then export the PDF or an Overleaf archive.

To practice first, use the [fluorescence example](docs/examples/README.md), which makes no model calls. See also the [writing and recovery guide](docs/WRITING_1.7.en.md).

<details>
<summary>What is in a run folder</summary>

| File | What to check |
| --- | --- |
| `final_paper.pdf` | The compiled manuscript |
| `content_refinement_workdir/final_refined_paper.tex` | The final LaTeX source |
| `citation_audit.md`, `citation_audit.json` | Whether citations match the bibliography, with verification status |
| `literature_agent_output/references_meta.json` | Sources, DOIs and links |
| `usage_report.json` | Cumulative calls, tokens and estimated cost by model, plus usage added in the latest resume |
| `pipeline_state.json` | Progress, failures and resume state of each stage |

</details>

## Interface

| Runs and logs | Citation audit |
| --- | --- |
| ![Run stages, cost and filterable logs](docs/screenshots/desktop-runs.webp) | ![Source and DOI of every reference](docs/screenshots/desktop-citations.webp) |
| **Figures: select a region, change only that part** | **Literature graph and reading order** |
| ![Selecting a legend and describing the change](docs/screenshots/desktop-figures.webp) | ![Knowledge graph, reading order and comparison table](docs/screenshots/desktop-library.webp) |
| **Research workshop** | **Environment** |
| ![Parameters and report of a data analysis workflow](docs/screenshots/desktop-research.webp) | ![Backend path, Python, model and literature settings](docs/screenshots/desktop-settings.webp) |

Press `⌘K` (macOS) or `Ctrl+K` (Windows) to jump to any project, view or action.

## Agent plugins

Seven platforms share **42 tools, 23 workflow skills, 8 resources and 8 prompts**, plus 71 tools that control a running Studio. The tool server needs only Python 3.9+ and installs no packages.

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio

# DeepSeek Harness (macOS Desktop)
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "github:FelixJiashengFu/paper-orchestra-studio#path:plugins/dsh"
```

Then ask the agent to call `po_check_environment` and tell it where your materials are, which template to use and what to do. For example:

> Use PaperOrchestra to check whether `~/notes/idea.md` and `~/notes/log.md` are enough for an ACS paper. List what is missing, and do not start generating yet.

In clients that support MCP Apps, `po_open_workbench` opens an embedded workbench. In DeepSeek Harness it is in the left sidebar.

![Project map in the embedded workbench](docs/assets/studio-workspace-1.6.png)

**Offline packages** [Claude Code](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-claude-code.zip) · [Antigravity](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-antigravity.zip) · [Codex](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-codex.zip) · [Qoder](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-qoder.zip) · [WorkBuddy / CodeBuddy](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-workbuddy.zip) · [Muse](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-muse.zip) · [DeepSeek Harness](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0-dsh.zip)

**Claude Desktop** [MCPB extension](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0.mcpb) · [Cowork plugin](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-studio-1.9.0.plugin) · [Claude Code sidebar](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/download/v1.9.0/paper-orchestra-pane-1.9.0.zip) (requires the main plugin)

[Setup and tools for every platform](plugins/README.md) · [Analysis guide (Chinese)](docs/STUDIO_PLUGINS_1.6.md) · [Coder workspaces](plugins/coder/README.md)

## Use a subscription you already have

You can generate papers without an API key. Install and sign in to an official CLI (Claude Code, Codex, Antigravity, Qoder, CodeBuddy or Muse), then select it in Studio under 环境与算力 → 模型服务 → 本机订阅, or set `PO_HOST_AGENT=auto` in the backend’s `.env`.

Calls count toward your own account’s quota. This mode sends text only: figures still go into the paper, but the model does not see them, and layout review from page screenshots is skipped. [Setup and verification notes](docs/SUBSCRIPTION.md#english-summary)

## Browser workbench

Extract the workbench ZIP and run `node server.mjs --open`, or double-click `start-panel.command` (macOS) or `start-panel.cmd` (Windows). It reads projects and logs from Studio through a local bridge, and can switch the subscription model or pause new calls during a run. [Guide](integrations/README.md)

| Overview | Subscription models and call history |
| --- | --- |
| ![Pipeline stage, current call and background jobs](docs/screenshots/09-live-workbench-overview.png) | ![Switching the subscription model and viewing each call](docs/screenshots/11-live-workbench-models.png) |

## How it works

```mermaid
flowchart LR
    UI["Desktop app · Tauri / React"] --> CLI["Writing pipeline · Python"]
    MCP["Agents · Python MCP"] --> CLI
    UI --> DB[("Projects and runs · SQLite")]
    MCP --> DB
    WEB["Browser workbench · Node.js"] -->|local bridge| UI
    CLI --> PLAN["Outline"]
    PLAN --> LIT["Search and screen literature"]
    PLAN --> FIG["Read or generate figures"]
    LIT --> WRITE["Draft → review and refine → compile"]
    FIG --> WRITE
    WRITE --> OUT["PDF · LaTeX · citation and usage reports"]
    CLI -. model per step .-> MODEL["Model APIs · local models · subscription CLIs"]
```

| Folder | Contents |
| --- | --- |
| [`paper-orchestra/`](paper-orchestra/README.md) | Python pipeline, templates and command-line tools |
| [`paper-orchestra-desktop/`](paper-orchestra-desktop/README.md) | Desktop app |
| [`plugins/`](plugins/README.md) | Plugins for seven agent platforms, generated from `plugins/shared/` |
| [`integrations/`](integrations/README.md) | Browser workbench, Qoder plugin and tool map |

### Where your data goes

- Projects, manuscripts, reports and keys stay on your machine. Keys are written to the backend’s `.env` and masked in logs.
- Once a run starts, your materials go to the models you chose, and search terms and paper titles go to the literature sources.
- Plotting and data analysis run Python code written by a model. It has a time limit and no API keys in its environment, but this is **not a sandbox**: it can still read files on your machine.

<a id="run-from-source-and-verify"></a>

## Run from source

You need Python 3.11+. The desktop app also needs Node.js 22.13+, Rust and the Tauri build dependencies for your platform. These Bash commands start at the repository root. On Windows the interpreter is `.venv\Scripts\python.exe`.

```bash
# Backend
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp -n .env.example .env
.venv/bin/python paper_writing_cli.py --help

# Desktop app
cd ../paper-orchestra-desktop
npm ci
npm run tauri dev
```

The [backend README](paper-orchestra/README.md) covers command-line options, resuming and a free offline demo. The [desktop README](paper-orchestra-desktop/README.md) (Chinese) covers building installers.

### Tests

Run from the repository root:

```bash
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests
(cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py)      # offline end-to-end with simulated models and sources
python3 plugins/scripts/verify_platforms.py --strict
python3 -m unittest discover -s plugins/tests
(cd paper-orchestra-desktop && npm test && npm run build)
cargo test --manifest-path paper-orchestra-desktop/src-tauri/Cargo.toml
```

| CI | Coverage |
| --- | --- |
| [Paper pipeline](.github/workflows/pipeline.yml) | Backend tests on Linux / 3.11, Windows / 3.12 and macOS / 3.13, plus three offline end-to-end scenarios with real TeX |
| [Plugin parity](.github/workflows/plugin-parity.yml) | Manifests, skills and MCP handshakes for seven platforms on Linux, macOS, Windows and Python 3.9 |
| [Desktop app](.github/workflows/desktop.yml) | Interface and Rust tests on macOS and Windows, installers after each merge |

Automated tests do not use paid models. The [subscription guide](docs/SUBSCRIPTION.md#english-summary) records what has been tried with each CLI.

## Documentation

| Topic | Guides |
| --- | --- |
| Getting started | [Installation](docs/INSTALL.md#english-quick-guide) · [Writing and recovery](docs/WRITING_1.7.en.md) · [Desktop app (Chinese)](paper-orchestra-desktop/README.md) |
| Models | [Providers and literature sources (Chinese)](paper-orchestra/docs/PROVIDERS_zh.md) · [Subscriptions](docs/SUBSCRIPTION.md#english-summary) |
| Literature and evidence | In Chinese: [Reference exchange](docs/REFERENCE_EXCHANGE.md) · [Citation trails](docs/CITATION_TRAIL.md) · [Evidence search](docs/EVIDENCE_SEARCH.md) |
| Revision and submission | In Chinese: [Prose checks](docs/PROSE_LINT.md) · [Source cleanup](docs/SOURCE_CLEANUP.md) · [Research archives](docs/RESEARCH_BUNDLE.md) · [Open-source tools](docs/OPEN_SOURCE_TOOLS.md) |
| Changes | [Release notes](docs/releases/) · [Backend changelog (Chinese)](paper-orchestra/CHANGELOG_zh.md) |

## License

[Apache License 2.0](LICENSE). Thanks to Google Research PaperOrchestra, Lattice, Nature-Paper-Skills and the authors of the LaTeX templates. [Third-party notices](THIRD_PARTY_NOTICES.md)
