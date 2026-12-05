"""Offline tests for MCP server enforcement rules and doc-code parity.

    python3 -m unittest discover -s plugins/tests -v
"""

import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

PLUGINS_DIR = Path(__file__).resolve().parents[1]
SERVER = PLUGINS_DIR / "shared" / "mcp_server" / "paper_orchestra_mcp.py"
sys.path.insert(0, str(PLUGINS_DIR / "scripts"))
import platforms as P  # noqa: E402


def load_server(data_dir: str):
    env = {
        "PAPER_ORCHESTRA_PLUGIN_DATA": data_dir,
        "PAPER_ORCHESTRA_DB": os.path.join(data_dir, "t.db"),
    }
    with mock.patch.dict(os.environ, env):
        spec = importlib.util.spec_from_file_location("po_mcp_hardening_test", SERVER)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod, mod.RuntimeContext()


class HardeningEnforcementTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        cls.root = Path(cls.tmp.name)
        cls.mod, cls.ctx = load_server(str(cls.root / "data"))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_po_projects_update_requires_and_checks_expected_updated_at(self):
        created = self.mod.tool_projects(
            self.ctx,
            {"action": "create", "title": "Optimistic Lock Test", "template_name": "cvpr2025"},
        )
        proj = created["project"]
        pid = proj["id"]
        ts1 = proj["updated_at"]

        with self.assertRaisesRegex(RuntimeError, "expected_updated_at"):
            self.mod.tool_projects(self.ctx, {"action": "update", "project_id": pid, "title": "No Lock"})

        with self.assertRaisesRegex(RuntimeError, "Conflict"):
            self.mod.tool_projects(
                self.ctx,
                {
                    "action": "update",
                    "project_id": pid,
                    "expected_updated_at": "1999-01-01T00:00:00Z",
                    "title": "Stale Lock",
                },
            )

        updated = self.mod.tool_projects(
            self.ctx,
            {
                "action": "update",
                "project_id": pid,
                "expected_updated_at": ts1,
                "title": "Locked Update OK",
            },
        )
        self.assertEqual(updated["project"]["title"], "Locked Update OK")

    def test_secret_path_guard_blocks_secrets_and_allows_examples(self):
        run_dir = self.root / "run_sec"
        run_dir.mkdir(parents=True, exist_ok=True)
        for name, body in (
            (".env", "OPENAI_API_KEY=sk-secret-1234567890"),
            ("providers.json", '{"custom": {"api_key": "secret"}}'),
            ("auth.json", '{"token": "secret"}'),
            ("key.pem", "-----BEGIN PRIVATE KEY-----"),
            (".env.example", "OPENAI_API_KEY="),
            ("providers.example.json", '{"custom": {}}'),
            ("notes.md", "# Safe notes\nhello\n"),
        ):
            (run_dir / name).write_text(body, encoding="utf-8")

        for secret_name in (".env", "providers.json", "auth.json", "key.pem"):
            secret_path = str(run_dir / secret_name)
            with self.assertRaisesRegex(RuntimeError, "Refused to read sensitive", msg=f"read_artifact:{secret_name}"):
                self.mod.tool_inspect_run(
                    self.ctx, {"run_dir": str(run_dir), "action": "read_artifact", "relative_path": secret_name}
                )
            with self.assertRaisesRegex(RuntimeError, "Refused to read sensitive", msg=f"intake:{secret_name}"):
                self.mod.tool_parse_intake_form(self.ctx, {"file_path": secret_path})
            with self.assertRaisesRegex(RuntimeError, "Refused to read sensitive", msg=f"import_file:{secret_name}"):
                self.mod.tool_custom_skills(self.ctx, {"action": "import_file", "file_path": secret_path})

        # Safe examples and normal markdown files are allowed
        ok_notes = self.mod.tool_inspect_run(
            self.ctx, {"run_dir": str(run_dir), "action": "read_artifact", "relative_path": "notes.md"}
        )
        self.assertIn("Safe notes", ok_notes["content"])
        ok_env_ex = self.mod.tool_inspect_run(
            self.ctx, {"run_dir": str(run_dir), "action": "read_artifact", "relative_path": ".env.example"}
        )
        self.assertIn("OPENAI_API_KEY=", ok_env_ex["content"])
        ok_prov_ex = self.mod.tool_inspect_run(
            self.ctx, {"run_dir": str(run_dir), "action": "read_artifact", "relative_path": "providers.example.json"}
        )
        self.assertIn("custom", ok_prov_ex["content"])

    def test_preflight_flags_layout_cheats_forbidden_packages_and_abstract_citations(self):
        tex_dir = self.root / "run_lint"
        tex_dir.mkdir(parents=True, exist_ok=True)
        (tex_dir / "main.tex").write_text(
            r"""\documentclass{article}
\usepackage[margin=1in]{geometry}
\usepackage{titlesec}
\begin{document}
\begin{abstract}
We improve performance \cite{a1}.
\end{abstract}
\section{Introduction}
% \vspace{-3mm} comment must be ignored
Body text.
\vspace{-3mm}
\addtolength{\textheight}{-5mm}
\linespread{0.92}
\end{document}
""",
            encoding="utf-8",
        )
        out = self.mod.tool_revision_toolkit(
            self.ctx,
            {
                "action": "preflight",
                "run_dir": str(tex_dir),
                "forbidden_packages": ["geometry", "titlesec"],
                "forbid_abstract_citations": True,
            },
        )
        self.assertFalse(out["ready"])
        checks = [b["check"] for b in out["blocking"]]
        self.assertIn("layout cheat: negative \\vspace hack", checks)
        self.assertIn("layout cheat: negative \\addtolength margin/spacing shrink", checks)
        self.assertIn("layout cheat: line-spacing shrink (\\baselinestretch / \\linespread)", checks)
        self.assertIn("forbidden package: geometry", checks)
        self.assertIn("forbidden package: titlesec", checks)
        self.assertIn("abstract contains citations", checks)
        vspace_entry = next(b for b in out["blocking"] if b["check"] == "layout cheat: negative \\vspace hack")
        self.assertEqual([h["line"] for h in vspace_entry["hits"]], [11])

        # Clean manuscript passes all new checks
        clean_dir = self.root / "run_clean"
        clean_dir.mkdir(parents=True, exist_ok=True)
        (clean_dir / "main.tex").write_text(
            r"""\documentclass{article}
\begin{document}
\begin{abstract}
Clean abstract without citations. % \cite{ignored}
\end{abstract}
\section{Introduction}
% \vspace{-3mm}
Clean body text.
\end{document}
""",
            encoding="utf-8",
        )
        clean_out = self.mod.tool_revision_toolkit(
            self.ctx,
            {
                "action": "preflight",
                "run_dir": str(clean_dir),
                "forbidden_packages": ["geometry", "titlesec"],
                "forbid_abstract_citations": True,
            },
        )
        self.assertTrue(clean_out["ready"])
        self.assertIn("no layout spacing cheats", clean_out["passed"])
        self.assertIn("no forbidden packages loaded", clean_out["passed"])
        self.assertIn("no citations in abstract", clean_out["passed"])


class DocCodeParityTest(unittest.TestCase):
    def test_plugins_readme_matches_six_platforms_and_real_skill_count(self):
        readme = (PLUGINS_DIR / "README.md").read_text(encoding="utf-8")
        for stale in ("Five agent platforms", "Five-Platform Parity", "ship it five times", "all five", "6 po-* Skills", "v1.1.0"):
            self.assertNotIn(stale, readme)
        for key in P.PLATFORMS:
            self.assertIn(key, readme, f"missing platform key {key!r} in plugins/README.md")
        shared_count = len(P.shared_skill_names())
        self.assertIn(f"{shared_count} shared", readme)

    def test_no_nonexistent_deadline_month_in_shared_skills(self):
        for name in P.shared_skill_names():
            text = (P.SHARED_SKILLS_DIR / name / "SKILL.md").read_text(encoding="utf-8")
            self.assertNotIn("deadline month", text, name)

    def test_no_duplicate_platform_agents_md_files(self):
        for rel in (
            PLUGINS_DIR / "antigravity" / "rules" / "AGENTS.md",
            PLUGINS_DIR / "codex" / "AGENTS.md",
            PLUGINS_DIR / "muse" / "AGENTS.md",
        ):
            self.assertFalse(rel.exists(), f"duplicate AGENTS.md should stay deleted: {rel}")

    def test_server_instructions_are_concise_and_non_empty(self):
        mod, _ = load_server(str(Path(tempfile.gettempdir()) / "po-doc-parity-check"))
        inst = mod.SERVER_INSTRUCTIONS
        self.assertTrue(inst.strip())
        self.assertLessEqual(len(inst), 1200)


if __name__ == "__main__":
    unittest.main()
