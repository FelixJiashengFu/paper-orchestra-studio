"""Offline prose review and opt-in integration with the official Vale CLI."""

import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest import mock

MODULE = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "po_prose_lint.py"
spec = importlib.util.spec_from_file_location("po_prose_lint", MODULE)
lint = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lint)

TEXT = ("\\section{Results}\n\\begin{equation}x=TODO\\end{equation} \\cite{TODO} TODO\n"
        "首次报道显著提高。\\% 直接导致大幅提高 % TODO\nThe the model clearly proves this for the first time.\n")


class ProseLintTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.paper = self.root / "draft"
        self.paper.mkdir()
        self.source = self.paper / "main.tex"
        self.source.write_bytes(TEXT.encode())

    def call(self, path=None, **kwargs):
        return lint.run(dict(source_path=str(path or self.source), **kwargs))

    def test_generic_openers_are_review_cues_and_preserve_the_source(self):
        path = self.paper / "notes.md"
        text = "众所周知，值得注意的是，样本有差异。\nIt is worth noting that the sample is small.\n"
        path.write_bytes(text.encode())
        report = self.call(path)
        self.assertEqual(report["counts"], {"GenericOpening": 1, "LongLeadIn": 2})
        self.assertEqual(path.read_bytes(), text.encode())
        self.assertEqual(report["issues"][-1]["line"], 2)

    def test_bilingual_positions_no_model_or_command(self):
        with mock.patch.object(lint.subprocess, "run", side_effect=AssertionError):
            report = self.call()
        self.assertEqual(report["status"], "completed")
        self.assertEqual(report["ran"], ["builtin"])
        self.assertEqual(report["issueCount"], 7)
        self.assertEqual(report["counts"], {"Placeholder": 1, "Novelty": 2, "VagueQuantity": 1,
                                           "StatisticalClaim": 1, "Causality": 1, "Overclaim": 1})
        for issue in report["issues"]:
            line = TEXT.splitlines()[issue["line"] - 1]
            self.assertTrue(line[issue["column"]-1:].startswith(issue["match"]))
            self.assertTrue(issue["review"])
        self.assertEqual(report["sourceSha256"], hashlib.sha256(TEXT.encode()).hexdigest())
        self.assertEqual(self.source.read_bytes(), TEXT.encode())
        short = self.call(limit=2)
        self.assertTrue(short["truncated"])
        self.assertEqual(short["issues"], report["issues"][:2])
        self.assertEqual(short["counts"], report["counts"])

    def test_markdown_skip_fences_inline_code_comments_and_math(self):
        path = self.paper / "draft.md"
        code = "`"
        text = (f"{code * 3}py\nTODO\n{code * 3}\n{code}TODO{code} 正文待核实。\n"
                "$TODO$ <!--\nTODO\n--> TODO\n~~~\nTODO\n~~~\n$$\nTODO\n$$\n")
        path.write_bytes(text.encode())
        out = self.call(path)
        self.assertEqual([(i["line"], i["column"], i["match"]) for i in out["issues"]],
                         [(4, 10, "待核实"), (7, 5, "TODO")])

    def test_blank_math_and_missing_matches_are_not_claim_verification(self):
        self.source.write_text("\\begin{verbatim}\nTODO\n\\end{verbatim}\n\\[ TODO \\]\n", encoding="utf-8")
        out = self.call()
        self.assertEqual(out["issues"], [])
        self.assertIn("do not verify", out["notice"])

    def test_reject_invalid_inputs(self):
        for kwargs in ({"engine": "other"}, {"limit": True}, {"limit": 201}, {"config": "/tmp"},
                       {"path": "main.tex"}, {"path": self.paper / "draft.pdf"}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                self.call(**kwargs)
        self.source.write_bytes(b"A" * (1024 * 1024 + 1))
        with self.assertRaises(ValueError):
            self.call()

    @unittest.skipIf(os.name == "nt", "Windows symlinks require privileges")
    def test_do_not_follow_input_symlinks(self):
        link = self.paper / "link.tex"
        link.symlink_to(self.source)
        with self.assertRaises(ValueError):
            self.call(link)

    def test_no_project_vale_or_silent_fallback(self):
        with mock.patch.object(lint.shutil, "which", return_value=str(self.paper / "vale")), \
                mock.patch.object(lint.subprocess, "run", side_effect=AssertionError):
            with self.assertRaisesRegex(RuntimeError, "Vale unavailable"):
                self.call(engine="vale")
            report = self.call(engine="both")
        self.assertEqual(report["ran"], ["builtin"])
        self.assertEqual(report["status"], "partial")
        self.assertEqual(report["issueCount"], 7)
        self.assertTrue(report["warnings"])

    def test_explicit_isolated_vale_config_and_no_inherited_hooks(self):
        def fake_run(command, **kwargs):
            work = Path(kwargs["cwd"])
            self.assertNotEqual(work, self.paper)
            self.assertIn("--no-global", command)
            self.assertIn("--config=.vale.ini", command)
            self.assertEqual(command[-1], "draft.txt")
            self.assertNotIn("VALE_CONFIG_PATH", kwargs["env"])
            self.assertNotIn("OPENAI_API_KEY", kwargs["env"])
            self.assertNotIn(self.source.name, command)
            self.assertNotIn("\\cite{TODO}", (work / "draft.txt").read_text("utf-8"))
            self.assertEqual(
                {p.stem for p in (work / "styles" / "Studio").glob("*.yml")},
                {"Placeholder", "Novelty", "VagueQuantity", "StatisticalClaim", "Causality",
                 "Overclaim", "Repetition", "LongLeadIn", "GenericOpening"},
            )
            self.assertNotIn("Packages", (work / ".vale.ini").read_text("utf-8"))
            kwargs["stdout"].write(b'{"draft.txt":[{"Check":"Studio.Novelty","Line":500,"Span":[1],"Match":"bad"}]}')
            return subprocess.CompletedProcess(command, 0)

        with mock.patch.object(lint.shutil, "which", return_value=str(self.root / "vale")), \
                mock.patch.dict(os.environ, {"VALE_CONFIG_PATH": "local", "OPENAI_API_KEY": "private"}), \
                mock.patch.object(lint.subprocess, "run", side_effect=fake_run) as called:
            with self.assertRaisesRegex(RuntimeError, "invalid report"):
                self.call(engine="vale")
        self.assertFalse(Path(called.call_args.kwargs["cwd"]).exists())

    @unittest.skipUnless(os.getenv("PO_TEST_VALE") == "1", "optional live Vale check")
    def test_installed_vale(self):
        config = self.paper / ".vale.ini"
        config.write_text("StylesPath = invalid\n[*]\nBasedOnStyles = Invalid\n", encoding="utf-8")
        with mock.patch.dict(os.environ, {"VALE_CONFIG_PATH": str(config)}):
            result = self.call(engine="both")
            self.assertEqual(result["status"], "completed", result["warnings"])
            self.assertEqual(result["ran"], ["builtin", "vale"])
            self.assertEqual(result["issueCount"], 8)
            for issue in result["issues"]:
                if issue["rule"] == "Repetition":
                    self.assertEqual(issue["engines"], ["vale"])
                    self.assertEqual(issue["match"], "The the")
                else:
                    self.assertEqual(issue["engines"], ["builtin", "vale"])
            self.source.write_bytes(b"A sentence.")
            self.assertEqual(self.call(engine="vale")["issueCount"], 0)
