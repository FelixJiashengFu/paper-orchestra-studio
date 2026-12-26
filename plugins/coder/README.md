# PaperOrchestra Studio in Coder (coder.com) workspaces

Coder provisions remote workspaces in which Claude Code or Codex run. It has no plugin format of its own, so this folder is a deployment recipe that installs the regular Claude Code and Codex bundles. The features are the same: 42 `po_*` tools, 71 bridge tools and 23 skills.

```bash
# inside a workspace
curl -fsSL https://raw.githubusercontent.com/FelixJiashengFu/paper-orchestra-studio/main/plugins/coder/install-in-workspace.sh | bash
```

| File | Use |
| --- | --- |
| `install-in-workspace.sh` | Run it in a workspace or as a startup script. It clones or updates this repository, checks the tool server, installs the plugin into Claude Code and adds the marketplace to Codex, if those CLIs exist. It never deletes anything. |
| `paper-orchestra.tf` | Template snippet for the registry's `claude-code` module. It runs the script before the agent starts and registers both servers. |

Set `PO_STUDIO_DIR`, `PO_STUDIO_REF` or `PO_STUDIO_REPO` to change the folder, branch or repository.

## Notes

- The workspace image needs `git` and `python3`, and `node` 20+ for the bridge. Compiling and generating papers also need LaTeX, Pandoc and the backend (`scripts/setup-backend.sh`).
- Studio does not run in a workspace without a display, so the bridge tools report that it is not running. The `po_*` tools work without it.
- **Shared workspaces need API keys.** [Subscription mode](../../docs/SUBSCRIPTION.md) uses a personal plan through the vendor's CLI. It is for one person on their own machine, because the vendors' terms do not allow sharing a plan.
- `paper-orchestra.tf` follows the module's README and has not been applied to a live Coder deployment. `verify_platforms.py` checks the script's syntax and that the servers named in the template answer.

[All platforms](../README.md)
