# PaperOrchestra Studio for Qoder

Adds PaperOrchestra to Qoder Desktop: 42 tools, 23 workflow skills and the `paper-orchestra-auditor` agent, plus 71 tools that work with a running Studio.

## Install

Download the `-qoder.zip` package from the [latest release](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) and install it as a local plugin. In a new session, make sure the plugin and its skills are selected for the active agent.

Requirements: Qoder Desktop with local plugin support, and `python3` 3.9+ on `PATH`. The Studio bridge needs Node.js 20+, which Qoder provides.

## Use

Start with `po_check_environment`, then ask, for example:

- List my PaperOrchestra projects and what each one is missing.
- Check the templates, models and TeX setup.
- Audit my latest manuscript and check its references.
- Profile this data file.

Ask for `po_open_workbench` with `{"tab":"insights"}` to open the analysis page, and press `⌘K` or `Ctrl+K` there to find a project or tool. If the host shows text only, ask for `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html`.

## Two servers

| Server | Works without Studio | What it does |
| --- | --- | --- |
| `paper_orchestra` (Python) | Yes | The 42 `po_*` tools, 8 resources and 8 prompts that all platforms share |
| `paper_orchestra_studio` (Node.js) | No, but it can start Studio | 71 tools for projects, runs, research workflows, literature, figures, LaTeX, submission checks and export in the desktop app |

Use `studio_status` to check the connection and `open_studio` to show a page of the app. Background work returns a `jobId`: ask for `job_status`, or `list_runs` for paper runs. Quitting Studio ends the tasks it hosts.

If Studio is not in the default place, set `PAPER_ORCHESTRA_STUDIO_APP` to its executable. If you use another data folder, set the same `PAPER_ORCHESTRA_STUDIO_DATA_DIR` for Studio and Qoder.

## Security

The bridge talks only to Studio on this machine, using a private token of the current user. Keys, SSH credentials and backend paths stay in Studio. Interactive SSH and file transfer are available only in the app. Models and literature services you configured are still contacted as usual.

[All platforms](../../plugins/README.md) · [Subscription mode](../../docs/SUBSCRIPTION.md)
