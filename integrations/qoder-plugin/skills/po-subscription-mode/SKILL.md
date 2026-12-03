---
name: po-subscription-mode
description: >
  This skill should be used when the user wants PaperOrchestra to run on the
  AI subscription they already pay for instead of an API key: "use my Claude
  Pro / Max plan", "use my ChatGPT Plus / Pro plan", "use my Gemini or Google
  AI plan", "use Qoder credits", "use WorkBuddy / CodeBuddy", "I have no API
  key", "which quota does this use", or when a run fails with a usage-limit or
  not-logged-in error from an agent CLI (订阅额度、不用 API Key、用我的会员、
  额度用完、未登录).
---

# PaperOrchestra on your own subscription (no API key)

PaperOrchestra needs a language model for writing, planning and reviewing. There are two ways to get one without any provider API key. Both stay on the user's machine and the user's own account.

## Route A: you do the writing (always available)

You, the agent the user is talking to, are already paid for by their subscription. Use the deterministic `po_*` tools for everything that is not writing, and write the text yourself in this conversation:

| Step | Tool (no LLM call inside) |
| --- | --- |
| Find and screen papers | `po_literature_library` (8 scholarly sources), `po_reference_sync` (Zotero) |
| Reference metadata | `po_revision_toolkit` (`doi_to_bibtex`, `open_access`, `retraction_check`, `grobid_references`) |
| Templates and LaTeX | `po_list_templates`, `po_latex_workbench` (open, save, compile, SyncTeX) |
| Checks | `po_submission_audit`, `po_revision_toolkit` (`preflight`, `latex_lint`, `reporting_checklist`) |
| Export | `po_export_document` |

Good for one section, an abstract, a reviewer reply, a figure caption, or a paper you want to steer paragraph by paragraph. Nothing to configure.

## Route B: the backend runs on the agent CLI (full pipeline, SOPs)

`po_start_paper_run`, `po_run_sop`, `po_data_analysis`, `po_figure_studio` and `po_latex_copilot` start backend jobs that make many model calls on their own. In subscription mode each of those calls is one headless run of the official agent CLI installed on this machine:

| `host_agent` | Command it runs | Charged to |
| --- | --- | --- |
| `claude-code` | `claude -p` | Claude Pro / Max / Team |
| `codex` | `codex exec` | ChatGPT Plus / Pro / Business |
| `antigravity` | `agy -p` | Google AI Pro / Ultra |
| `qoder` | `qodercli -p` | Qoder credits / Pro |
| `codebuddy` | `codebuddy -p` | CodeBuddy / WorkBuddy plan |
| `muse` | `muse exec` | Meta Muse |

### Turn it on

1. `po_settings_and_setup(action="subscription_status")`. Read `installed`, `thisPlatform` and `nextStep`.
2. If the CLI of the user's plan is not installed, give them the install and sign-in line from `agents[].signIn` and stop there. Never ask for, read, or paste a login token, cookie or `auth.json`: signing in happens in the CLI itself.
3. `po_settings_and_setup(action="set_host_agent", host_agent="auto")`. `auto` picks this platform's own CLI when it is installed, otherwise the first installed one. Pass a name to choose a specific one, `off` to go back to API keys.
4. `po_check_environment`: `hostAgent.enabled` is true, `cliFound` is true. `po_check_providers` only runs `<cli> --version` for these entries, so checking costs nothing.

### Rules while it is on

- Leave every model field on `auto`. Other providers' keys in `.env` are ignored and their model names are served by the CLI (strict mode). `set_host_agent` with `strict=false` lets explicitly named models of other providers keep their own keys.
- Before `po_start_paper_run`, tell the user that a full paper makes dozens of model calls against their plan's limits, and wait for their go-ahead. Prefer Route A for short pieces.
- Calls are text only: images are described, not attached. Model web search and image generation by another provider are off; literature comes from the scholarly sources and diagrams are drawn as code.
- A specific model: `<host_agent>:<model>`, for example `claude-code:sonnet` or `codex:gpt-6.2-sol`, or set `CLAUDE_CODE_DEFAULT_MODEL` / `CODEX_DEFAULT_MODEL` / ... in `.env`.

### What it does, and what it must never be used for

The backend starts the vendor's own unmodified CLI as a child process, in an empty folder, with its tools switched off. It does not read or forward the CLI's credentials, does not call the vendor's servers itself, and opens no port. Any pay-as-you-go key in the environment (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, ...) is removed from the CLI's environment so a run cannot silently switch to per-token billing.

This is for one person on their own machine with their own account. Do not set it up on a shared server, a hosted workspace other people use, or CI for a public repository, and do not use it to serve other people's requests: the vendors' terms do not allow sharing or reselling a personal plan. Use API keys there. Plans and their rules change; if a vendor's current terms say otherwise, the terms win.

### If a run fails

- "额度已用完或被限速" / usage limit: the plan's limit is reached. Wait for the reset, then `po_projects(resume_run)`: finished stages are kept.
- "请在终端运行一次 ... 完成登录" / not logged in: the user signs in once in a terminal.
- "找不到 ... 命令行": not installed or not on PATH. Set `<NAME>_CLI` (for example `CLAUDE_CODE_CLI`) to the binary's path.
- Timeouts on long sections: lower `PO_<NAME>_REASONING_EFFORT`, or raise `PO_<NAME>_TIMEOUT` (seconds, default 1800). `PO_AGENT_*` sets the same for every CLI.

Full notes, verified versions and the per-platform steps: `docs/SUBSCRIPTION.md` in the repository.
