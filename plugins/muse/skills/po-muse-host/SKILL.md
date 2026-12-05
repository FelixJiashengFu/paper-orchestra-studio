---
name: po-muse-host
description: Explain and check PaperOrchestra's Muse-only mode, where every backend LLM step runs on the user's own Muse Code sign-in and no other LLM API is called. Use when the user asks which model or quota PaperOrchestra uses in Muse, asks about API keys, cost or allowance (额度, 用量, API key), or when a po_* run fails with a `muse exec` error.
---

# PaperOrchestra in Muse (Muse Allowance Only)

This plugin starts the backend with `PO_HOST_AGENT=muse`, routing backend LLM calls to the signed-in `muse exec` CLI (text-only; literature uses scholarly APIs, diagrams use Matplotlib/SVG code).

- **Inspect readiness**: Call `po_check_environment` (`hostAgent.enabled=true`, `cliFound=true`) or `po_check_providers` (runs `muse --version` only, zero quota spent).
- **Check allowance**: Ask the user to run `muse usage` in a terminal; never read `~/.config/muse/auth.json` or ask for another provider's API key.
- **Usage rule**: Leave model fields on `auto` (or `muse:<model-id>`). Confirm with the user before starting `po_start_paper_run` (many calls against their Muse allowance), and write short pieces directly in this conversation.
