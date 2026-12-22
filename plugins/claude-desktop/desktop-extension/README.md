# PaperOrchestra Studio — Claude Desktop Extension (`.mcpb`)

The standalone MCPB extension (`manifest_version: "0.3"`, v1.7.0) installs in Claude Desktop on macOS, Windows, and Linux. It runs the shared Python MCP server with **42 model-visible `po_*` tools**, **1 app-only snapshot**, and the **Workbench and Tool Tree MCP Apps**. Supported workflows include LaTeX editing with a SyncTeX PDF preview, figure audits, abstract revisions, author reports, desktop bridge calls, and provider configuration checks.

Open the **Analysis** tab with `po_open_workbench` and `{"tab":"insights"}`. Use `⌘K` or `Ctrl+K` to find a project or tool. In a text-only host, request `po_export_document` with `action=workspace` and a new absolute `out_path` ending in `.html` to view the project map offline.

## GUI Configuration Fields (`user_config`)
- **PaperOrchestra Backend Directory** (optional): Override path to `paper-orchestra/` when not auto-detected via Desktop App SQLite settings or `~/paper-orchestra`.
- **Backend Python Executable** (optional): Explicit `.venv` Python interpreter containing scientific packages.
- **Default PDF Output Directory** (optional): Default directory for exported PDFs when no `--out` path is specified.
- **Default HTML Output Directory** (optional): Default directory for exported interactive Artifacts-style HTML reports.

Drag or open `../dist/paper-orchestra-studio.mcpb` with Claude Desktop to install.
