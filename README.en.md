<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="PaperOrchestra Studio">

# PaperOrchestra Studio

**A local AI workbench that takes a research idea all the way to a submission**

Multi-agent paper pipeline · LaTeX desktop workbench · the same plugin on six agent platforms · runs on the AI subscription you already have

[简体中文](README.md) · **English**

[![Release](https://img.shields.io/github/v/release/FelixJiashengFu/paper-orchestra-studio?color=2b4a70&label=release)](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)
[![Plugin parity](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml/badge.svg)](https://github.com/FelixJiashengFu/paper-orchestra-studio/actions/workflows/plugin-parity.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-2b4a70)](LICENSE)
![Platforms](https://img.shields.io/badge/desktop-macOS%20%7C%20Windows-2b4a70)
![Python](https://img.shields.io/badge/python-3.11%2B-2b4a70)
![MCP](https://img.shields.io/badge/MCP-24%20tools%20%2B%2071%20bridge-2b4a70)
![No API key needed](https://img.shields.io/badge/API%20key-optional-3a7d5c)

[Download](#download) · [Quick start](#quick-start) · [No API key](#use-your-subscription-no-api-key) · [Features](#features) · [Agent plugins](#agent-platform-plugins) · [Open-source toolbox](#open-source-toolbox) · [Docs](#documentation)

<img src="docs/screenshots/01-workspace.png" width="880" alt="Paper workspace: template choice and per-step model routing">

</div>

> The interface and most of the detailed documentation are in Chinese. This page is the English overview; the [Chinese README](README.md) is the complete reference.

---

## What it is

PaperOrchestra Studio turns a research idea and an experiment log into a paper that **compiles, can be checked, and is ready to submit**, entirely on your own computer. It is a deep extension of Google's open-source multi-agent framework [`google-research/paper-orchestra`](https://github.com/google-research/paper-orchestra): the original behaviour is kept, and on top of it come a cross-platform desktop workbench (macOS and Windows), per-step routing across 20+ model platforms, scholarly search over 8 sources, a two-way SyncTeX editor, 19 conference and journal LaTeX templates, offline submission checks, a research studio, and a reader with multi-format export.

| How you want to work | Entry point | What you need |
| --- | --- | --- |
| **Ask an agent and let it run** | The same plugin for Claude Code, Google Antigravity, OpenAI Codex, Qoder, WorkBuddy / CodeBuddy and Meta Muse | That platform's subscription. [No API key required](#use-your-subscription-no-api-key) |
| **A workbench you can see** | Tauri desktop app (macOS, Windows) | Python 3.11+, TeX; models through API keys or a subscription |
| **Inside your own scripts** | `paper_writing_cli.py` | Same as above |
| **Watch a run and switch models on the fly** | Live paper workbench (browser, `integrations/live-workbench`) | Node 22+. Projects and runs come from the desktop app; its 订阅模型 (subscription models) page also works without it |

All of them share one Python backend and one data store. With the desktop app running, agents can also drive it directly through the bridge server.

Three things the project does not compromise on:

- **Nothing is made up.** DOIs, citations, numbers and grant IDs are never invented. Every run writes a citation audit, and what cannot be confirmed is labelled as unverifiable.
- **Local first.** Manuscripts, the library and keys stay on your machine. Keys live only in `paper-orchestra/.env` and are masked in logs.
- **Honest about limits.** What is covered by automated tests and what has not yet been run in a real environment is [listed item by item](#verified-and-not-yet-verified).

---

## Quick start

### Option 1: inside an agent (fastest)

```bash
# Claude Code
claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio
claude plugin install paper-orchestra-studio@paper-orchestra-studio

# OpenAI Codex
codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio
```

The other platforms are in the [install table](#agent-platform-plugins). Then tell the agent:

> Check the PaperOrchestra environment, then use my subscription to write `~/idea.md` and `~/experiments.md` up as a paper in the NeurIPS template.

The agent calls `po_check_environment`, turns on [subscription mode](#use-your-subscription-no-api-key), starts the pipeline and reports progress. The backend has to be set up once first (step ② below, or let the agent walk you through it with `po_settings_and_setup(action="setup_info")`).

### Option 2: desktop app

<a id="download"></a>

Download from the **[Releases page](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest)**:

| System | Desktop app | Python backend (required) |
| --- | --- | --- |
| Windows 10/11 | `PaperOrchestra-Studio_<version>_x64-setup.exe` | `PaperOrchestra-Backend-<version>.zip`, then run `setup-backend.ps1` |
| macOS 11+ (Intel and Apple silicon) | `PaperOrchestra-Studio_<version>_universal.dmg` | `PaperOrchestra-Backend-<version>.zip`, then run `setup-backend.sh` |

> The desktop app has its own version number: the installers in the v1.3.0 release are still `0.1.0` (the app has not changed since v0.1.0 and was only rebuilt). The backend, plugin and live workbench packages follow v1.3.0.

The same page has the plugin package for each platform, `paper-orchestra-studio-<version>-<platform>.zip` (`claude-code`, `antigravity`, `codex`, `qoder`, `workbuddy`, `muse`), and the one-click Claude Desktop extension `paper-orchestra-studio-<version>.mcpb`. See [plugins/README.md](plugins/README.md).

Three steps: **① install Python 3.11+ and TeX → ② unzip the backend and run the setup script → ③ install the app, then either enter an API key under "环境与算力" or add `PO_HOST_AGENT=auto` to `.env` to use a subscription.** The installers are not code-signed yet; the first-launch system prompts are explained in the [install guide](docs/INSTALL.md) (Chinese).

### Option 3: from source

See [Run from source](#run-from-source).

---

## Use your subscription: no API key

Already paying for Claude, ChatGPT, Google AI, Qoder, WorkBuddy or Muse? There is no need to pay again for an API. In subscription mode every model call of the backend pipeline becomes one headless run of **the official CLI on your own machine**, signed in with your own account.

| Your plan | `PO_HOST_AGENT` | Command the backend runs | Status |
| --- | --- | --- | --- |
| Claude Pro / Max / Team | `claude-code` | `claude -p` | verified with a real call |
| ChatGPT Plus / Pro / Business | `codex` | `codex exec` | flags checked against the CLI, not yet run signed in |
| Google AI Pro / Ultra | `antigravity` | `agy -p` | a whole paper run on a real subscription (Windows) |
| Qoder | `qoder` | `qodercli -p` | flags checked against the CLI, not yet run signed in |
| WorkBuddy / CodeBuddy | `codebuddy` | `codebuddy -p` | flags checked against the CLI, not yet run signed in |
| Meta Muse | `muse` | `muse exec` | call format measured on Muse Code |

**Turn it on** (either way):

```text
Tell the agent: use my subscription for PaperOrchestra
```

```ini
# or add one line to paper-orchestra/.env (the desktop app and the CLI read it too)
PO_HOST_AGENT=auto        # this platform's own CLI first; or name one: claude-code / codex / ...
```

**How it stays safe and within the rules:**

- It runs the official CLI you installed and signed in to, unmodified. The project **never reads, copies or forwards** its credentials, and the pipeline itself opens no port.
- Each call runs in an empty temporary folder that is deleted afterwards, with the CLI's tools and MCP servers switched off and no permission-bypass flag.
- Pay-as-you-go keys in the environment are removed from the child process, so a run **cannot silently switch from your plan to per-token billing**.
- **Personal use only: one person, their own machine, their own account.** On a shared server, a hosted workspace, CI for a public repository, or anything that serves other people's requests, use API keys. No vendor allows sharing or reselling a personal plan.

**Text only:** subscription mode currently hands the CLI text only, so no image reaches the model. Figure critique and captions are judged from the written figure description (plus the source data or methods text), the writing step does not see the figures themselves, and the page-image format review is skipped. Figure files and captions still go into the paper.

**Switch model and effort at any time, and see what the AI is doing:** open the live workbench (double-click `integrations/live-workbench/start-panel.cmd` on Windows, or double-click `start-panel.command` in the same folder on macOS) and pick 订阅模型 in its sidebar, or run `python paper-orchestra/tools/agent_panel.py` without the workbench. Both share one settings file and are reachable only from this machine.

- Pick the model and reasoning effort (the Antigravity list comes straight from `agy models`) and press 应用 (apply). A run that is already going uses them from its next call; the call in progress finishes with the old setting, and nothing restarts.
- 暂停新调用 (pause new calls) lets the call in progress finish and holds new ones until you press 继续 (resume), for when you want to switch models without cutting a step short.
- The page lists calls in progress, counts calls, time and tokens per pipeline step, and shows the model, effort and outcome of each recent call. The call log holds only the step, model, effort, time, token counts and, for a failed call, the first line of the CLI's error; never prompts or answers.

<p align="center"><img src="docs/screenshots/08-live-workbench-subscription-models.png" width="820" alt="The live workbench's subscription models page: call in progress, call totals, per-step statistics and the model and effort settings"></p>

Short pieces (one section, an abstract, a reviewer reply) do not even need the switch: let the agent in the conversation write, while the `po_*` tools search, compile and check. Both routes, the tunables and the FAQ are in **[docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md)** (Chinese, with an English summary).

---

## How it fits together

```mermaid
flowchart TB
    A1["<b>Agent platforms</b><br/>Claude Code · Antigravity · Codex<br/>Qoder · WorkBuddy · Muse"]
    A2["<b>Desktop app</b><br/>Tauri + React"]
    A3["<b>Command line</b><br/>paper_writing_cli.py"]
    A4["<b>Live paper workbench</b><br/>browser · watch runs · switch models"]

    subgraph P["Plugin layer: one source, six platforms"]
        direction LR
        B3["13 workflow skills<br/>submission auditor subagent"]
        B1["Python MCP server<br/>24 po_* tools · 2 interactive apps"]
        B2["Studio bridge server<br/>71 tools"]
    end

    subgraph C["Python backend: paper-orchestra"]
        direction LR
        C1["Multi-agent pipeline<br/>outline → literature → figures → writing → review → format"]
        C2["Research SOPs · figure studio<br/>LaTeX copilot · data analysis"]
        C3["Citation audit · submission checks<br/>usage and cost report"]
        C1 ~~~ C2 ~~~ C3
    end

    D1["<b>API keys</b><br/>20+ platforms · per-step routing over 19 steps"]
    D2["<b>A subscription</b><br/>headless runs of the official CLI on this machine"]
    E1["<b>Scholarly data</b><br/>8 search sources · Zotero · Overleaf"]
    E2["<b>Open-source tools</b><br/>TeX · ChkTeX · GROBID · Unpaywall"]

    A1 --> P
    B2 -. drives .-> A2
    A4 -. reads projects and runs .-> A2
    A4 -. model, effort, pause .-> D2
    B1 --> C
    A2 --> C
    A3 --> C
    C --> D1
    C --> D2
    C --> E1
    C --> E2
```

---

## Features

- **20+ model platforms, routed per step.** OpenAI, Anthropic, Gemini, DeepSeek, Qwen, Kimi, Zhipu GLM, Tencent Hunyuan, Baidu ERNIE, SiliconFlow, OpenRouter, Ollama, LM Studio, vLLM and more, plus custom gateways through `providers.json`. Each of the 19 pipeline steps (outline, literature screening, figure planning, styling and generation, writing, polishing, simulated review...) can use its own model. Token use and a live cost estimate are recorded in `usage_report.json`.
- **Rate-limited search over 8 sources, with two layers of citation checking.** Semantic Scholar, arXiv, OpenAlex, Crossref, dblp, Europe PMC, PubMed and CORE share one rate limiter. Every run writes an offline `citation_audit.json / .md`, and the desktop app can verify DOI, authors and year online against Crossref, arXiv and Semantic Scholar.
- **19 LaTeX templates.** Conferences: CVPR 2025, ICLR 2025, NeurIPS 2026, ICML 2026, AAAI 2027, ACL / ARR, IEEE Conference, ACM sigconf. Journals and others: *Nature*, *Nature Methods*, *Nature Biotechnology*, *npj Computational Materials*, ACS (JCTC / JPC / JCIM), AIP J. Chem. Phys., RSC PCCP, Elsevier Comput. Mater. Sci., a Chinese journal template (GB/T 7714), and MCM/ICM and CUMCM modelling-contest templates. Journal templates carry a `venue.json` that steers the writing style; conference prompts are untouched.
- **AI-native LaTeX workbench with submission checks.** A CodeMirror and pdf.js editor with two-way SyncTeX, a manuscript check-up (word counts without comments and floats, AI-writing tells, figure and caption checks, placeholder scan, statistics and journal statements), arXiv package, double-blind check, LaTeX log diagnosis, latexdiff and one-click Overleaf export.
- **Research studio.** Six SOPs (six-step close reading, fabrication-proof literature review, topic selection from scratch, seven-step reproduction, mathematical modelling, reversible cleaning and self-repairing data analysis) with live stages, streaming logs, cancel, and live token and cost monitoring, plus a figure studio where you drag a box over a region to refine only that part.
- **Library and knowledge graph, compute and memory, skills, formal audit.** A local library with a citation graph, long-term project memory, remote SSH and GPU hosts, skills imported from GitHub, and Lean 4 proof checking (`lean-audit`).
- **Reader and export.** Markdown, KaTeX, Mermaid, table of contents and full-screen preview, with export to Word, PDF, HTML and a local Google Drive folder.

### Screens

| | | |
| :---: | :---: | :---: |
| [![Paper workspace](docs/screenshots/01-workspace.png)](docs/screenshots/01-workspace.png)<br/>**Paper workspace**<br/>template and per-step models | [![Research studio](docs/screenshots/02-research-studio-artifacts.png)](docs/screenshots/02-research-studio-artifacts.png)<br/>**Research studio**<br/>SOPs, reader and export | [![Figure review bench](docs/screenshots/03-figure-review-bench.png)](docs/screenshots/03-figure-review-bench.png)<br/>**Figure review bench**<br/>box-select local edits |
| [![Library and knowledge graph](docs/screenshots/04-library-knowledge-graph.png)](docs/screenshots/04-library-knowledge-graph.png)<br/>**Library and knowledge graph**<br/>reading order and comparison matrix | [![Results and submission tools](docs/screenshots/05-artifacts-audit-usage.png)](docs/screenshots/05-artifacts-audit-usage.png)<br/>**Results and submission tools**<br/>citation audit and check-up | [![Environment and compute](docs/screenshots/06-settings-providers-gpu.png)](docs/screenshots/06-settings-providers-gpu.png)<br/>**Environment and compute**<br/>SSH, GPU and long-term memory |

Live paper workbench (browser; the subscription models page and the overview's AI activity card are new in v1.3.0):

| | |
| :---: | :---: |
| [![Live overview](docs/screenshots/07-live-workbench-overview.png)](docs/screenshots/07-live-workbench-overview.png)<br/>**Live overview**<br/>current run, stage progress and what the AI is doing | [![Subscription models](docs/screenshots/08-live-workbench-subscription-models.png)](docs/screenshots/08-live-workbench-subscription-models.png)<br/>**Subscription models**<br/>switch model and effort, see every call |

A worked example for each screen, on the paper *Onset of Subdiffusion in Dephased Quasiperiodic Lattices*, is in the [Chinese README](README.md#实际使用界面与实例说明). The two workbench screenshots show the real page filled with demo data: the call log is sized after a real subscription run on Windows (67 calls for outline, literature and figures), with made-up paths and times; it is not that run's raw record.

---

## Agent platform plugins

The same feature set on every platform, all generated from `plugins/shared/`:

- a **zero-dependency Python MCP server**: 24 model-visible tools, 6 resources (two of them MCP Apps: a nine-tab workbench and a tool tree) and 5 prompts;
- a **Studio desktop bridge server** (Node): 71 tools that drive the running desktop app;
- **13 workflow skills** and a submission-auditor subagent (shipped as a skill where the host has no subagent format).

| Platform | Bundle | Install |
| --- | --- | --- |
| **Claude Code** (and Claude Desktop Cowork) | `plugins/claude-desktop/cowork-plugin/` | `claude plugin marketplace add FelixJiashengFu/paper-orchestra-studio` |
| **Google Antigravity** | `plugins/antigravity/` | `agy plugin install <path>` |
| **OpenAI Codex** | `plugins/codex/` | `codex plugin marketplace add FelixJiashengFu/paper-orchestra-studio` |
| **Qoder** | `integrations/qoder-plugin/` | `qoder plugins install <path>`, or install the zip in Qoder Desktop |
| **WorkBuddy / CodeBuddy** | `plugins/workbuddy/` | add the marketplace from the repository folder, or install the zip |
| **Meta Muse** (Muse Code) | `plugins/muse/` | `muse plugins install <path>`, then `muse plugins approve paper-orchestra-studio`. Runs every model step on your Muse sign-in by default. See [plugins/muse/README.md](plugins/muse/README.md) |
| Coder (coder.com) workspaces | `plugins/coder/` | run `install-in-workspace.sh` in the workspace (Coder hosts Claude Code and Codex, which load the same bundles) |

Manifest formats, MCP registration and the full tool list: **[plugins/README.md](plugins/README.md)**.

### Verify and package

```bash
python3 plugins/scripts/verify_platforms.py --strict   # 59 checks: manifests, files, skills, subagents, marketplaces, and a real start of both MCP servers per host
python3 -m unittest discover -s plugins/tests -v       # the same checks plus unit tests; CI runs them on Ubuntu, macOS and Windows
python3 plugins/scripts/install.py --platform all      # build each platform's zip into plugins/dist/ and print the install steps
```

### Verified and not yet verified

| Covered by automated checks | Not yet verified in a real environment |
| --- | --- |
| Manifests, files, skills and tool lists of the five bundles compared one by one | How each host application actually loads the bundle: the verifier only starts the MCP servers the way the host would |
| Both MCP servers in every bundle start and complete the handshake | `po_reference_sync` against a real Zotero account and a real Overleaf project (unit tests use mock services) |
| Offline unit tests of `po_revision_toolkit` and `po_reference_sync` | `plugins/coder/paper-orchestra.tf` on a real Coder deployment |
| CI on Ubuntu, macOS and Windows | |
| Muse: routing, `muse exec` arguments and output parsing (offline, fake CLI); headless call format measured on Muse Code 1.4.14 / 1.4.25 | A whole paper on Muse; loading the plugin in the Muse for Mac app |
| Subscription mode: call arguments, output parsing, key removal and error classes for five CLIs (offline); the whole pipeline end to end with no key through a stand-in CLI; one real backend call through `claude` 2.1.335 (Linux); a whole paper on a Google AI subscription through `agy` 1.5.22 on Windows: 87 calls, no failures, about 1 h 40 min, a 9-page PDF, every citation found in the references and all 32 DOIs verified | A whole paper on a Claude subscription; signed-in runs of Codex, Qoder and CodeBuddy (flags were only checked against each `--help`) |
| Open-source toolbox: offline tests of the four new actions (stand-in ChkTeX, local fake GROBID, stubbed network replies) | Real ChkTeX, doi.org, Unpaywall and GROBID |
| Subscription models page and standalone panel: offline tests that pause and model changes also reach queued calls and that an interrupted call logs its end and returns its slot; the Node and Python sides compared on the CLI table, the settings file and the call statistics; pairing, token and origin checks of the workbench endpoints. In one real `agy` run on Windows, the calls were logged (step, model, time and tokens), and after the model was switched on the subscription models page mid-run, the following calls used the new model | Pausing new calls during a real run (offline tests only so far); how the page looks on macOS |

Smoke test after installing: ask the agent to call `po_check_environment`. If something does not install, please open an issue with the platform and its version.

---

## Open-source toolbox

Every tool is **optional**: used when installed, skipped when not. Nothing is bundled, and manuscripts are not sent to third parties.

| Capability | Tool | Call |
| --- | --- | --- |
| LaTeX lint | ChkTeX, lacheck | `po_revision_toolkit(latex_lint)` |
| DOI to registrar BibTeX | Crossref / DataCite content negotiation | `po_revision_toolkit(doi_to_bibtex)` |
| Legal open-access copies | Unpaywall | `po_revision_toolkit(open_access)` |
| PDF to structured references | GROBID (local server) | `po_revision_toolkit(grobid_references)` |
| Retraction and correction notices | Crossref | `po_revision_toolkit(retraction_check)` |
| Reference management and collaboration | Zotero, Overleaf git | `po_reference_sync` |
| Diffs, conversion, formal checking | latexdiff, pandoc, Lean 4 | `po_submission_audit`, `po_export_document` |

`po_revision_toolkit(action="toolbox_status")` lists what is ready on this machine. A ranked list of further candidates (Tectonic, arxiv-latex-cleaner, bibtex-tidy, Docling, marker, MinerU, LanguageTool, Vale and others, with licences and caveats) is in **[docs/OPEN_SOURCE_TOOLS.md](docs/OPEN_SOURCE_TOOLS.md)** (Chinese).

---

## Repository layout

```text
paper-orchestra-studio/
├── paper-orchestra/            # Python multi-agent pipeline, templates, audit and submission tools, unit tests
├── paper-orchestra-desktop/    # Tauri (Rust + React/TypeScript) desktop app and packaging scripts
├── plugins/                    # Native plugin bundles per platform, shared MCP server / UI / skills,
│                               #   the Claude Code sidebar pane, the Coder recipe, and sync / verify / package scripts
├── integrations/               # Qoder plugin, live paper workbench (live-workbench/, with the subscription models page), tool tree, canvas console
├── scripts/                    # One-step backend setup (setup-backend.ps1 / .sh)
├── docs/                       # Install guide, subscription mode, open-source toolbox, release notes, screenshots
├── LICENSE                     # Apache License 2.0
└── THIRD_PARTY_NOTICES.md      # Upstream and third-party attributions
```

---

## Run from source

```bash
# 1. Python backend (Python 3.11+)
cd paper-orchestra
python3 -m venv .venv
.venv/bin/python -m pip install --prefer-binary -r requirements.txt
cp .env.example .env          # add a provider key, or PO_HOST_AGENT=auto

# 2. Desktop app (Node 20+ and Rust)
cd ../paper-orchestra-desktop
npm install
npm run tauri dev
```

A TeX distribution (MacTeX or BasicTeX on macOS, TeX Live or MiKTeX on Windows) is needed to compile PDFs locally. Installers: `./scripts/build-macos.sh` and `powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1`.

## Tests

```bash
# Python unit tests (offline, no real API key)
paper-orchestra/.venv/bin/python -m unittest discover -s paper-orchestra/tests -v

# Offline end-to-end run of the whole pipeline (including the keyless subscription scenario)
cd paper-orchestra && .venv/bin/python tests/e2e/run_e2e.py

# Plugin parity across platforms (includes the Node / Python parity tests of the workbench's subscription models page; needs Node 22+)
python3 -m unittest discover -s plugins/tests -v

# Front-end type check and Rust unit tests
cd paper-orchestra-desktop
npx tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## Documentation

| Topic | Where |
| --- | --- |
| Step-by-step installation | [docs/INSTALL.md](docs/INSTALL.md) (Chinese) |
| Subscription mode, no API key | [docs/SUBSCRIPTION.md](docs/SUBSCRIPTION.md) (Chinese, English summary) |
| Starting the live workbench and the other integrations | [integrations/README.md](integrations/README.md) |
| Open-source tools, integrated and suggested | [docs/OPEN_SOURCE_TOOLS.md](docs/OPEN_SOURCE_TOOLS.md) (Chinese) |
| Plugin manifests and the full tool list | [plugins/README.md](plugins/README.md) |
| Model platforms, `providers.json`, environment variables | [paper-orchestra/docs/PROVIDERS_zh.md](paper-orchestra/docs/PROVIDERS_zh.md) (Chinese) |
| Command line | [paper-orchestra/README.md](paper-orchestra/README.md) |
| Desktop app | [paper-orchestra-desktop/README.md](paper-orchestra-desktop/README.md) |
| Release notes | [docs/releases/](docs/releases/) |

---

## License and acknowledgements

Released under the **Apache License 2.0**. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Thanks to [`google-research/paper-orchestra`](https://github.com/google-research/paper-orchestra), [`leo1oel/lattice`](https://github.com/leo1oel/lattice) and [`Boom5426/Nature-Paper-Skills`](https://github.com/Boom5426/Nature-Paper-Skills).

Claude, ChatGPT, Codex, Gemini, Antigravity, Qoder, WorkBuddy, CodeBuddy and Muse are trademarks of their owners. This project is not affiliated with or endorsed by those companies; it only starts the official clients that users install themselves.
