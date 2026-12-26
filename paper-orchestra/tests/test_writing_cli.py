"""Exercise the CLI preflight, output snapshot and command status without providers."""

import contextlib
from datetime import date
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import paper_writing_cli as cli


class WritingCliTests(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.source = Path(root.name) / "input"
        self.source.mkdir()
        for name in ("idea_sparse.md", "experimental_log.md"):
            (self.source / name).write_text("Notes for the manuscript", encoding="utf-8")
        self.template = Path(root.name) / "template"
        self.template.mkdir()
        (self.template / "template.tex").touch()
        (self.template / "guidelines.md").touch()
        self.output = Path(root.name) / "run"

    def invoke(self, *args, output=None):
        cmd = [
            "paper_writing_cli.py",
            "--raw_materials_dir", str(self.source),
            "--latex_template_dir", str(self.template),
            "--output_dir", str(self.output if output is None else output),
            *args,
        ]
        with mock.patch.object(sys, "argv", cmd), contextlib.redirect_stdout(io.StringIO()):
            return cli.main()

    def test_preflight_works_before_provider_setup_and_creates_nothing(self):
        with mock.patch.object(cli, "_mask_api_keys_in_output") as load_providers:
            self.assertEqual(self.invoke("--check-inputs", "--use_plotting"), 0)
        load_providers.assert_not_called()
        self.assertFalse(self.output.exists())

    def test_rejects_nested_output_and_missing_resume_target(self):
        for args, output in (
            (("--check-inputs",), self.source / "nested"),
            (("--check-inputs", "--resume"), self.output),
            (("--check-inputs", "--use_plotting", "typo"), self.output),
        ):
            with self.subTest(args=args, output=output):
                with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                    self.invoke(*args, output=output)
                self.assertEqual(error.exception.code, 2)
                self.assertFalse(output.exists())

    def test_default_cutoff_includes_current_month_at_year_end(self):
        self.assertEqual(cli._default_research_cutoff(date(2026, 12, 10)), "2027-01")
        self.assertEqual(cli._default_research_cutoff(date(2026, 1, 1)), "2026-02")

    def test_failed_pipeline_returns_nonzero_and_refreshes_materials(self):
        snapshot = self.output / "raw_materials"
        snapshot.mkdir(parents=True)
        old_file = snapshot / "obsolete.md"
        old_file.touch()
        with mock.patch.object(cli, "_mask_api_keys_in_output"), mock.patch.object(
            cli, "_run_pipeline", return_value=False
        ) as run_pipeline:
            status = self.invoke(
                "--resume", "--writer_model_name", "ollama:local",
                "--reflection_model_name", "ollama:local",
            )
        self.assertEqual(status, 1)
        run_pipeline.assert_called_once()
        self.assertFalse(old_file.exists())
        self.assertTrue((snapshot / "idea_sparse.md").is_file())

    def test_missing_latex_is_said_before_any_model_is_paid(self):
        for found, warned in (("/usr/bin/pdflatex", False), (None, True)):
            with self.subTest(found=found), mock.patch("builtins.print") as said:
                def run(*args):
                    self.assertEqual("LaTeX was not found" in str(said.call_args_list), warned)
                    return True

                with mock.patch.object(cli, "_mask_api_keys_in_output"), \
                        mock.patch.object(cli.shutil, "which", return_value=found), \
                        mock.patch.object(cli, "_run_pipeline", side_effect=run):
                    status = self.invoke("--writer_model_name", "ollama:local", "--reflection_model_name", "ollama:local")
                self.assertEqual(status, 0)


if __name__ == "__main__":
    unittest.main()
