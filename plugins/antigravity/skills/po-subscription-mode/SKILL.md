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

# PaperOrchestra on Your Own Subscription (No API Key)

Two local routes require no provider API key:
- **Route A (Write directly in chat — zero setup)**: Use deterministic `po_*` tools (`po_literature_library`, `po_reference_sync`, `po_revision_toolkit`, `po_list_templates`, `po_latex_workbench`, `po_submission_audit`, `po_export_document`) and draft/revise prose yourself in this conversation. Prefer Route A for individual sections, abstracts, captions, or reviewer replies.
- **Route B (Backend runs on official agent CLI)**: Call `po_settings_and_setup(action='subscription_status')` to inspect installed CLIs and sign-in steps, then `set_host_agent(host_agent='auto')` (or a specific CLI name; `off` restores API keys). Verify via `po_check_environment` (`hostAgent.enabled=true`, `cliFound=true`).

## Rules & Boundaries
- Never ask for, read, or paste login tokens, cookies, or CLI `auth.json` files.
- Leave model fields on `auto` in strict mode (or use `<host_agent>:<model>`). Backend headless calls are text-only (diagrams use code; literature uses scholarly APIs).
- Before `po_start_paper_run`, warn the user that a full paper makes dozens of calls against their subscription quota and wait for confirmation.
- Personal machine and personal account use only — never configure subscription mode on shared servers, multi-user workspaces, or public CI to serve others' requests (vendor terms govern).
- See `docs/SUBSCRIPTION.md` for full parameters and control-panel details.
