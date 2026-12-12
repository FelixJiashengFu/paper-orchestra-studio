"""Offline by default. Set PO_TEST_CLEANUP_TOOLS=1 to exercise installed tools."""

import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest import mock

MODULE = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "po_source_cleanup.py"
spec = importlib.util.spec_from_file_location("po_source_cleanup", MODULE)
cleanup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cleanup)

BIB = ("@article{b, title={B}, author={Jose\u0301}, doi={10.1234/demo}}\r\n"
       "@article{a, title={A}, doi={10.1234/demo}}\r\n")
TEX = ("\\documentclass{article}\n\\begin{document}\n\\begin{itemize}\n\\item Hello % PRIVATE_NOTE\n"
       "\\end{itemize}\n\\bibliography{refs}\n\\end{document}\n")


class SourceCleanupTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.paper = self.root / "paper"
        self.paper.mkdir()
        self.bib = self.paper / "refs.bib"
        self.bib.write_bytes(BIB.encode())
        self.tex = self.paper / "main.tex"
        self.tex.write_bytes(TEX.encode())
        self.dest = self.root / "copy.bib"

    def call(self, action="bib_nfc", source=None, **kwargs):
        return cleanup.run(dict(action=action, source_path=str(source or self.bib), **kwargs))

    def test_nfc_preview_and_hashed_copy_preserve_original_and_line_breaks(self):
        with mock.patch.object(cleanup, "_exec", side_effect=AssertionError):
            preview = self.call(out_path=str(self.dest))
            self.assertEqual(preview["nonNfcLines"], [1])
            self.assertTrue(preview["dryRun"])
            self.assertFalse(self.dest.exists())
            copy = self.call(dry_run=False, out_path=str(self.dest), expected_sha256=preview["sourceSha256"])
        self.assertEqual(self.bib.read_bytes(), BIB.encode())
        self.assertEqual(copy["entriesDetected"], 2)
        self.assertEqual(self.dest.read_bytes(), BIB.replace("e\u0301", "é").encode())
        self.assertEqual(copy["outputSha256"], hashlib.sha256(self.dest.read_bytes()).hexdigest())
        self.assertFalse(self.call(source=self.dest)["changed"])
        with self.assertRaises(FileExistsError):
            self.call(dry_run=False, out_path=str(self.dest))

    def test_reject_changed_input_or_key(self):
        old = self.call()["sourceSha256"]
        self.bib.write_text("@misc{Jose\u0301, title={A}}", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Source changed"):
            self.call(dry_run=False, out_path=str(self.dest), expected_sha256=old)
        with self.assertRaisesRegex(RuntimeError, "citation keys"):
            self.call(dry_run=False, out_path=str(self.dest))
        self.assertFalse(self.dest.exists())

    def test_duplicate_keys_and_bounded_preview(self):
        self.bib.write_bytes(("@article{a, title={e\u0301}}\n" * 2000).encode())
        out = self.call()
        self.assertEqual(out["duplicateKeys"], ["a"])
        self.assertEqual(out["nonNfcLineCount"], 2000)
        self.assertEqual(len(out["nonNfcLines"]), 50)
        self.assertTrue(out["previewTruncated"])
        self.assertLessEqual(len(out["preview"]), 6000)

    def test_fail_closed_on_invalid_paths_flags_and_encoding(self):
        for kwargs in ({"dry_run": "false"}, {"source": "relative.bib"}, {"flags": "--merge"},
                       {"dry_run": False}, {"dry_run": False, "out_path": str(self.root / "copy.py")},
                       {"source": self.tex}, {"source": self.paper / ".." / "paper" / "refs.bib"}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                self.call(**kwargs)
        with self.assertRaises(FileExistsError):
            self.call(dry_run=False, out_path=str(self.bib))
        self.bib.write_bytes(b"\xff")
        with self.assertRaises(UnicodeError):
            self.call(dry_run=False, out_path=str(self.dest))
        self.assertFalse(self.dest.exists())

    @unittest.skipIf(os.name == "nt", "Windows symlinks require additional privileges")
    def test_refuse_symlinks_in_inputs_output_parents_and_tree(self):
        link = self.paper / "link.bib"
        link.symlink_to(self.bib)
        parent = self.root / "alias"
        parent.symlink_to(self.paper, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.call(source=link)
        with self.assertRaises(ValueError):
            self.call(source=parent / "refs.bib")
        with self.assertRaises(ValueError):
            self.call(dry_run=False, out_path=str(parent / "new.bib"))
        with self.assertRaises(ValueError):
            self.call("arxiv_clean", self.paper)
        self.assertFalse((self.paper / "new.bib").exists())

    def test_reject_project_binary_and_changed_cite_keys(self):
        with mock.patch.object(cleanup.shutil, "which", return_value=str(self.paper / "bibtex-tidy")), \
                mock.patch.object(cleanup.subprocess, "run", side_effect=AssertionError), \
                self.assertRaisesRegex(RuntimeError, "unavailable"):
            self.call("bib_tidy")

        def losing_formatter(action, work, source_dir):
            self.assertEqual(action, "bib_tidy")
            self.assertEqual((work / "source.bib").read_bytes(), BIB.encode())
            (work / "result.bib").write_bytes(b"@article{b, title={B}}")
            return []

        with mock.patch.object(cleanup, "_exec", losing_formatter), self.assertRaisesRegex(RuntimeError, "keys"):
            self.call("bib_tidy", dry_run=False, out_path=str(self.dest))
        self.assertFalse(self.dest.exists())
        self.assertEqual(self.bib.read_bytes(), BIB.encode())

    def test_latexindent_no_local_config_or_env_and_handles_timeout(self):
        (self.paper / "localSettings.yaml").write_bytes(b"private")
        with mock.patch.object(cleanup.shutil, "which", return_value=str(self.root / "latexindent")), \
                mock.patch.dict(os.environ, {"OPENAI_API_KEY": "private", "PERL5OPT": "private"}), \
                mock.patch.object(cleanup.subprocess, "run", side_effect=subprocess.TimeoutExpired("tool", 45)) as run:
            with self.assertRaisesRegex(RuntimeError, "timed out"):
                self.call("latexindent", self.tex)
        args, options = run.call_args
        self.assertIn("-d", args[0])
        self.assertFalse(options.get("shell"))
        self.assertNotIn("OPENAI_API_KEY", options["env"])
        self.assertNotIn("PERL5OPT", options["env"])
        self.assertFalse(options["cwd"].exists())
        self.assertEqual(self.tex.read_bytes(), TEX.encode())

    def test_arxiv_export_only_known_inputs_in_new_folder(self):
        (self.paper / ".env").write_bytes(b"private")
        (self.paper / "cleaner_config.yaml").write_bytes(b"private")
        (self.paper / "fig").mkdir()
        (self.paper / "fig" / "unused.png").write_bytes(b"figure")
        dest = self.root / "clean"

        def cleaner(action, work, source_dir):
            self.assertEqual(action, "arxiv_clean")
            staged = work / "source"
            self.assertFalse((staged / ".env").exists())
            self.assertFalse((staged / "cleaner_config.yaml").exists())
            out = work / "source_arXiv"
            out.mkdir()
            (out / "main.tex").write_bytes(TEX.replace("PRIVATE_NOTE", "").encode())
            (out / "refs.bib").write_bytes(BIB.encode())

        with mock.patch.object(cleanup, "_exec", cleaner):
            preview = self.call("arxiv_clean", self.paper)
            self.assertEqual(preview["removed"], ["fig/unused.png"])
            self.assertEqual(preview["excluded"], [".env", "cleaner_config.yaml"])
            self.assertEqual(preview["modified"], ["main.tex"])
            self.assertFalse(dest.exists())
            self.call("arxiv_clean", self.paper, dry_run=False, out_path=str(dest),
                      expected_sha256=preview["sourceSha256"])
            with self.assertRaises(FileExistsError):
                self.call("arxiv_clean", self.paper, dry_run=False, out_path=str(dest))
            with self.assertRaises(ValueError):
                self.call("arxiv_clean", self.paper, dry_run=False, out_path=str(self.paper / "nested"))
        self.assertEqual(self.tex.read_bytes(), TEX.encode())
        self.assertNotIn(b"PRIVATE_NOTE", (dest / "main.tex").read_bytes())
        self.assertEqual(sorted(p.name for p in dest.iterdir()), ["main.tex", "refs.bib"])

    def test_refuse_unexpected_cleaner_output(self):
        def cleaner(action, work, source_dir):
            result = work / "source_arXiv"
            result.mkdir()
            (result / "main.tex").write_bytes(TEX.encode())
            (result / "extra.tex").write_bytes(b"surprise")

        with mock.patch.object(cleanup, "_exec", cleaner), self.assertRaisesRegex(RuntimeError, "unexpected"):
            self.call("arxiv_clean", self.paper, dry_run=False, out_path=str(self.root / "out"))
        self.assertFalse((self.root / "out").exists())

    @unittest.skipUnless(os.getenv("PO_TEST_CLEANUP_TOOLS") == "1", "optional live CLI check")
    def test_installed_commands(self):
        for action, source, name in (("bib_tidy", self.bib, "formatted.bib"),
                                     ("latexindent", self.tex, "indented.tex"),
                                     ("arxiv_clean", self.paper, "clean")):
            with self.subTest(action=action):
                out = self.root / name
                preview = self.call(action, source)
                copy = self.call(action, source, out_path=str(out), dry_run=False,
                                 expected_sha256=preview["sourceSha256"])
                self.assertEqual(preview["outputSha256"], copy["outputSha256"])
                self.assertTrue(copy["changed"])
                if action == "bib_tidy":
                    self.assertEqual(copy["entriesDetected"], 2)
                    self.assertTrue(any("DUPLICATE_ENTRY" in w for w in copy["warnings"]))
                    self.assertTrue(out.read_text("utf-8").startswith("@article{a,"))
                if action == "latexindent":
                    self.assertRegex(out.read_text("utf-8"), r"\n[ \t]+\\item Hello")
                if action == "arxiv_clean":
                    self.assertNotIn(b"PRIVATE_NOTE", (out / "main.tex").read_bytes())
                    self.assertTrue((out / "refs.bib").is_file())
                self.assertEqual(self.tex.read_bytes(), TEX.encode())
                self.assertEqual(self.bib.read_bytes(), BIB.encode())
