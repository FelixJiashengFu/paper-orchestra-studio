"""Offline tests for subscription mode in the shared MCP server.

`po_settings_and_setup` (`subscription_status`, `set_host_agent`) and the
`hostAgent` / `subscriptionAgents` fields of `po_check_environment`. The agent
CLIs are empty executables: nothing here starts one.

    python3 -m unittest discover -s plugins/tests -v
"""

import importlib.util
import os
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest import mock

SERVER = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "paper_orchestra_mcp.py"
HOST_KEYS = ("PO_HOST_AGENT", "PO_HOST_AGENT_STRICT", "PO_HOST_PLATFORM", "CLAUDECODE", "CLAUDE_CODE_CLI",
             "CODEX_CLI", "ANTIGRAVITY_CLI", "QODER_CLI", "CODEBUDDY_CLI", "MUSE_CLI", "PAPER_ORCHESTRA_ENV_FILE")


@unittest.skipIf(sys.platform.startswith("win"), "the stand-in CLIs are POSIX executables")
class SubscriptionModeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.bin = root / "bin"
        self.bin.mkdir()
        self.repo = root / "paper-orchestra"
        (self.repo / "tools").mkdir(parents=True)
        (self.repo / "paper_writing_cli.py").write_text("", encoding="utf-8")
        self.env_file = self.repo / ".env"
        env = {k: "" for k in HOST_KEYS}
        env.update({"PAPER_ORCHESTRA_PLUGIN_DATA": str(root / "data"), "PAPER_ORCHESTRA_DB": str(root / "data" / "t.db"),
                    "PAPER_ORCHESTRA_REPO": str(self.repo), "HOME": str(root), "PATH": str(self.bin)})
        self.patch = mock.patch.dict(os.environ, env)
        self.patch.start()
        spec = importlib.util.spec_from_file_location("po_mcp_subscription_test", SERVER)
        self.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.mod)
        # Only the stand-ins count as installed, whatever this machine really has.
        self.which = mock.patch.object(self.mod, "_enriched_path", lambda: str(self.bin))
        self.which.start()

    def tearDown(self):
        self.which.stop()
        self.patch.stop()
        self.tmp.cleanup()

    def install(self, *binaries):
        for name in binaries:
            path = self.bin / name
            path.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            path.chmod(path.stat().st_mode | stat.S_IEXEC)

    def ctx(self):
        return self.mod.RuntimeContext()

    def setup_tool(self, ctx, **args):
        return self.mod.tool_settings_and_setup(ctx, args)

    def test_off_by_default_and_lists_what_is_installed(self):
        self.install("codex", "qodercli")
        ctx = self.ctx()
        status = self.setup_tool(ctx, action="subscription_status")
        self.assertFalse(status["hostAgent"]["enabled"])
        self.assertEqual(status["installed"], ["codex", "qoder"])
        self.assertEqual([a["name"] for a in status["agents"]],
                         ["claude-code", "codex", "antigravity", "qoder", "codebuddy", "muse"])
        self.assertIn("set_host_agent", status["nextStep"])
        env = self.mod.tool_check_environment(ctx, {})
        self.assertFalse(env["hostAgent"]["enabled"])
        self.assertEqual([a["name"] for a in env["subscriptionAgents"] if a["cliFound"]], ["codex", "qoder"])

    def test_set_host_agent_writes_env_and_keeps_other_lines(self):
        self.install("claude")
        self.env_file.write_text("# my keys\nOPENAI_API_KEY=sk-keep-me\nPO_HOST_AGENT=off\n", encoding="utf-8")
        ctx = self.ctx()
        out = self.setup_tool(ctx, action="set_host_agent", host_agent="claude", strict=False)
        self.assertEqual(out["written"]["PO_HOST_AGENT"], "claude-code")
        text = self.env_file.read_text(encoding="utf-8")
        self.assertIn("# my keys\nOPENAI_API_KEY=sk-keep-me\nPO_HOST_AGENT=claude-code\n", text)
        self.assertIn("PO_HOST_AGENT_STRICT=0", text)
        self.assertEqual(text.count("PO_HOST_AGENT="), 1)
        info = out["hostAgent"]
        self.assertEqual((info["enabled"], info["name"], info["strict"], info["cliFound"]),
                         (True, "claude-code", False, True))
        self.assertNotIn("sk-keep-me", repr(out))
        # A fresh server (new session) reads the same file and agrees.
        self.assertEqual(self.mod.tool_check_environment(self.ctx(), {})["hostAgent"]["name"], "claude-code")
        off = self.setup_tool(ctx, action="set_host_agent", host_agent="off")
        self.assertFalse(off["hostAgent"]["enabled"])
        self.assertIn("PO_HOST_AGENT=off", self.env_file.read_text(encoding="utf-8"))

    def test_env_file_is_created_when_missing(self):
        self.install("agy")
        out = self.setup_tool(self.ctx(), action="set_host_agent", host_agent="auto")
        self.assertTrue(self.env_file.is_file())
        self.assertEqual(out["hostAgent"]["name"], "antigravity")

    def test_setting_updates_the_effective_definition_in_env(self):
        self.install("codex")
        self.env_file.write_text("PO_HOST_AGENT=off\n# Active override\nexport PO_HOST_AGENT=off\n", encoding="utf-8")
        ctx = self.ctx()
        out = self.setup_tool(ctx, action="set_host_agent", host_agent="codex")
        self.assertEqual(out["hostAgent"]["name"], "codex")
        self.assertIn("# Active override\nPO_HOST_AGENT=codex", self.env_file.read_text(encoding="utf-8"))

    def test_auto_prefers_this_platform_and_passes_it_to_the_backend(self):
        self.install("claude", "codebuddy")
        with mock.patch.dict(os.environ, {"PO_HOST_AGENT": "auto"}):
            ctx = self.ctx()
            self.assertEqual(self.mod._host_agent(), "claude-code")  # first installed
            with mock.patch.dict(os.environ, {"PO_HOST_PLATFORM": "workbuddy"}):
                self.assertEqual(self.mod._host_agent(), "codebuddy")
                self.assertEqual(ctx.subprocess_env()["PO_HOST_PLATFORM"], "workbuddy")
            with mock.patch.object(self.mod, "_host_platform", lambda: "codebuddy"):
                self.assertEqual(ctx.subprocess_env()["PO_HOST_PLATFORM"], "codebuddy")

    def test_auto_without_any_cli_stays_off(self):
        with mock.patch.dict(os.environ, {"PO_HOST_AGENT": "auto"}):
            info = self.mod.tool_check_environment(self.ctx(), {})["hostAgent"]
        self.assertFalse(info["enabled"])
        self.assertIn("no agent CLI", info["note"])

    def test_refuses_unknown_or_missing_cli(self):
        ctx = self.ctx()
        with self.assertRaises(RuntimeError) as err:
            self.setup_tool(ctx, action="set_host_agent", host_agent="copilot")
        self.assertIn("claude-code", str(err.exception))
        with self.assertRaises(RuntimeError) as err:
            self.setup_tool(ctx, action="set_host_agent", host_agent="codex")
        self.assertIn("not installed", str(err.exception))
        self.assertFalse(self.env_file.exists())

    def test_bundle_tells_which_platform_it_is_for(self):
        plugins = SERVER.parents[2]
        for rel, agent in (("claude-desktop/cowork-plugin", "claude-code"), ("codex", "codex"),
                           ("antigravity", "antigravity"), ("workbuddy", "codebuddy"), ("muse", "muse"),
                           ("../integrations/qoder-plugin", "qoder")):
            bundled = (plugins / rel / "server" / "paper_orchestra_mcp.py").resolve()
            with mock.patch.object(self.mod, "__file__", str(bundled)):
                self.assertEqual(self.mod._host_platform(), agent, rel)
        self.assertEqual(self.mod._host_platform(), "")  # the shared source is in no bundle


if __name__ == "__main__":
    unittest.main()
