"""What tools write must not lose data, and what they return must be small and match the UI that reads it.

    python3 -m unittest discover -s plugins/tests -v
"""

import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import stat
import sys
import unittest
from unittest import mock

from support import TempDir
from test_hardening_and_doc_parity import PLUGINS_DIR, load_server

UI_SOURCE = PLUGINS_DIR / "shared" / "ui_src" / "workbench.ts"


class SavesAndResultsTest(unittest.TestCase):
    def setUp(self):
        temp = TempDir()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.mod, self.ctx = load_server(str(self.root / "data"))
        self.repo = self.root / "backend"
        self.repo.mkdir()
        (self.repo / "paper_writing_cli.py").touch()
        self.ctx.repo_dir = self.repo

    def add_job(self, status: str, number: int, usage: dict) -> str:
        run_dir = self.root / f"run{number}"
        run_dir.mkdir()
        (run_dir / "usage_report.json").write_text(json.dumps(usage), encoding="utf-8")
        job = self.root / "data" / "jobs" / f"paper_run_20261201_1200{number:02d}_abcdef"
        job.mkdir(parents=True)
        (job / "output.log").write_text("Traceback: the reason\n", encoding="utf-8")
        (job / "meta.json").write_text(json.dumps({
            "job_id": job.name, "kind": "paper_run", "title": "Paper", "run_id": "", "run_dir": str(run_dir),
            "log_path": str(job / "output.log"), "managed": True, "pid": os.getpid()}), encoding="utf-8")
        if status != "running":
            (job / "result.json").write_text(json.dumps({
                "status": status, "stage": "completed", "final_pdf": "", "exit_code": 0, "finished_at": "2026",
                "error_message": None}), encoding="utf-8")
        return job.name

    # ---------- saving

    def test_workbench_save_and_restore_detect_a_same_timestamp_edit(self):
        run = self.root / "latex"
        run.mkdir()
        target = run / "main.tex"
        target.write_bytes("原稿\r\n".encode())

        def call(action, **options):
            return self.mod.tool_latex_workbench(
                self.ctx, {"action": action, "run_dir": str(run), "tex_file": "main.tex", **options})

        first = call("read")
        self.assertEqual(first["revision"], hashlib.sha256(target.read_bytes()).hexdigest())
        saved = call("save", content="mine", expected_mtime_ms=first["mtimeMs"], expected_revision=first["revision"])
        self.assertEqual(saved["revision"], hashlib.sha256(b"mine").hexdigest())
        stat_before = target.stat()
        target.write_bytes(b"else")
        os.utime(target, ns=(stat_before.st_atime_ns, stat_before.st_mtime_ns))
        self.assertEqual(call("read")["mtimeMs"], saved["mtimeMs"])
        for operation in ("save", "restore"):
            with self.assertRaisesRegex(RuntimeError, "Conflict"):
                call(operation, content="new", expected_mtime_ms=saved["mtimeMs"], expected_revision=saved["revision"])
            self.assertEqual(target.read_bytes(), b"else")
        latest = call("read")
        self.assertTrue(call("save", content="else", expected_mtime_ms=latest["mtimeMs"])["unchanged"])
        restored = call("restore", expected_revision=latest["revision"])
        self.assertEqual(restored["revision"], first["revision"])
        self.assertEqual(target.read_bytes(), "原稿\r\n".encode())

    def test_figure_versions_can_be_checked_by_both_modify_operations(self):
        for action in ("revise", "restore"):
            with mock.patch.object(self.ctx, "run_json_tool", return_value={}) as run:
                self.mod.tool_figure_studio(self.ctx, {
                    "action": action, "bundle": str(self.root), "instruction": "move label",
                    "version": "v1", "expected_active": "v2",
                })
            argv = run.call_args.args[1]
            self.assertEqual(argv[argv.index("--expected-active") + 1], "v2")

    def test_saving_some_fields_of_a_paper_keeps_the_others(self):
        def save(item):
            return self.mod.tool_literature_library(self.ctx, {"action": "save", "item": item})["item"]

        first = save({"title": "Paper", "bibtex": "@article{a}", "ai_notes": "my notes", "pdf_path": "/a.pdf",
                      "year": 2024, "tags": ["x"], "key_claims": ["claim"]})
        marked = save({"id": first["id"], "read_status": "read", "aiNotes": ""})
        self.assertEqual(marked["read_status"], "read")
        self.assertEqual(marked["ai_notes"], "", "a field that is sent empty is cleared")
        for name in ("title", "bibtex", "pdf_path", "year", "tags", "key_claims", "created_at"):
            self.assertEqual(marked[name], first[name], name)

    def test_renaming_a_host_keeps_its_key_and_notes(self):
        def save(**args):
            return self.mod.tool_compute_and_memory(self.ctx, {"action": "save_host", **args})["host"]

        first = save(alias="gpu", host="gpu.example", username="me", port=2222, key_path="/k", notes="A100",
                     remote_work_dir="/work")
        renamed = save(host_id=first["id"], alias="lab gpu")
        self.assertEqual(renamed["alias"], "lab gpu")
        for name in ("host", "username", "port", "key_path", "notes", "remote_work_dir", "auth_type"):
            self.assertEqual(renamed[name], first[name], name)

    @unittest.skipIf(os.name == "nt", "POSIX permissions")
    def test_a_private_key_is_never_readable_by_others(self):
        seen = []
        real = os.chmod
        self.addCleanup(os.umask, os.umask(0o022))
        with mock.patch.object(self.mod.os, "chmod", side_effect=lambda path, mode: (seen.append(os.stat(path).st_mode), real(path, mode))):
            host = self.mod.tool_compute_and_memory(self.ctx, {
                "action": "save_host", "alias": "gpu", "host": "gpu.example", "private_key_pem": "KEY"})["host"]
        self.assertEqual({stat.S_IMODE(mode) for mode in seen}, {0o600}, "mode before it was tightened")
        self.assertEqual(Path(host["key_path"]).read_text(encoding="utf-8"), "KEY\n")

    def test_deleting_a_host_deletes_only_the_key_that_was_pasted(self):
        def save(**args):
            return self.mod.tool_compute_and_memory(self.ctx, {"action": "save_host", "host": "gpu.example", **args})["host"]

        own = self.root / "id_ed25519"
        own.write_text("MINE", encoding="utf-8")
        pasted, pointed = save(alias="a", private_key_pem="KEY"), save(alias="b", key_path=str(own))
        for host in (pasted, pointed):
            self.mod.tool_compute_and_memory(self.ctx, {"action": "delete_host", "host_id": host["id"]})
        self.assertFalse(Path(pasted["key_path"]).exists(), "the pasted key is still on disk")
        self.assertTrue(own.exists())

    # ---------- calls that would work in the same folder

    def together(self, *handlers) -> None:
        """Run the handlers as calls that arrived at the same time."""
        calls, errors = self.mod._Calls(), []

        def guarded(run):
            try:
                run()
            except Exception as exc:  # noqa: BLE001 - reported below
                errors.append(exc)

        for number, handler in enumerate(handlers):
            calls.start(number, lambda run=handler: guarded(run))
        self.assertTrue(calls.finish())
        self.assertEqual(errors, [])

    def overlap_probe(self) -> list:
        """A command that takes a moment and leaves `overlap` behind when two of it run at once."""
        script = self.root / "probe.py"
        script.write_text(
            "import os, pathlib, sys, time\n"
            "root = pathlib.Path(__file__).parent\n"
            "try:\n    (root / 'busy').mkdir()\n"
            "except FileExistsError:\n    (root / 'overlap').touch(); sys.exit()\n"
            "time.sleep(0.6)\n(root / 'busy').rmdir()\n", encoding="utf-8")
        return [sys.executable, str(script)]

    @unittest.skipIf(os.name == "nt", "uses a shell script as latexmk")
    def test_one_folder_is_compiled_by_one_call_at_a_time(self):
        latexmk = self.root / "latexmk"
        latexmk.write_text("#!/bin/sh\nexec '%s' '%s'\n" % tuple(self.overlap_probe()), encoding="utf-8")
        latexmk.chmod(0o755)
        run_dir = self.root / "paper"
        run_dir.mkdir()
        (run_dir / "main.tex").write_text("\\documentclass{article}\\begin{document}x\\end{document}", encoding="utf-8")
        with mock.patch.object(self.mod, "_which_tool", side_effect=lambda name: str(latexmk) if name == "latexmk" else None):
            self.together(*[lambda: self.mod.tool_latex_workbench(self.ctx, {"action": "compile", "run_dir": str(run_dir)})] * 3)
        self.assertFalse((self.root / "overlap").exists(), "two compiles wrote to the same folder at once")

    def test_reference_syncs_do_not_overlap(self):
        probe = self.overlap_probe()
        with mock.patch.object(self.mod, "_zotero_local_alive", side_effect=lambda: bool(self.mod._run(probe, timeout=20))):
            self.together(*[lambda: self.mod.tool_reference_sync(self.ctx, {"action": "status"})] * 3)
        self.assertFalse((self.root / "overlap").exists(), "two syncs worked on the same clone at once")

    def backend_script(self, name: str, body: str) -> None:
        """A stand-in for one of the backend's tools; `args` maps its options to their values."""
        script = self.repo / "tools" / name
        script.parent.mkdir(exist_ok=True)
        script.write_text("import json, pathlib, sys, time\n"
                          "args = dict(zip(sys.argv[2::2], sys.argv[3::2]))\n" + body, encoding="utf-8")
        self.ctx.python_bin = sys.executable

    def test_changes_to_one_figure_are_made_one_after_the_other(self):
        # Like the real tool: read the version list, wait for the model, write the list back.
        self.backend_script("figure_studio.py", (
            "manifest = pathlib.Path(args['--bundle'], 'manifest.json')\n"
            "versions = json.loads(manifest.read_text())\n"
            "time.sleep(0.3)\n"
            "manifest.write_text(json.dumps(versions + [args.get('--instruction') or args['--version']]))\n"
            "print(json.dumps({'ok': True}))\n"))
        bundle = self.root / "bundle"
        bundle.mkdir()
        (bundle / "manifest.json").write_text("[]", encoding="utf-8")
        changes = [{"action": "revise", "instruction": "first"}, {"action": "revise", "instruction": "second"},
                   {"action": "restore", "version": "v1"}, {"action": "revise", "instruction": "last"}]
        self.together(*[lambda change=change: self.mod.tool_figure_studio(self.ctx, {"bundle": str(bundle), **change})
                        for change in changes])
        self.assertEqual(json.loads((bundle / "manifest.json").read_text(encoding="utf-8")),
                         ["first", "second", "v1", "last"], "a change was lost or made out of order")

    def test_new_figures_in_one_folder_do_not_share_a_bundle(self):
        self.backend_script("figure_studio.py", (
            "bundle = pathlib.Path(args['--out-dir'], 'figure')\n"
            "if bundle.exists(): bundle = bundle.with_name('figure_2')\n"
            "time.sleep(0.3)\n"
            "bundle.mkdir()\n"
            "print(json.dumps({'ok': True}))\n"))
        figures = self.root / "figures"
        self.together(*[lambda: self.mod.tool_figure_studio(self.ctx, {"action": "create", "out_dir": str(figures), "prompt": "x"})] * 2)
        self.assertEqual(sorted(p.name for p in figures.iterdir()), ["figure", "figure_2"])

    def test_exports_with_one_title_get_their_own_files(self):
        self.backend_script("doc_exporter.py", (
            "time.sleep(0.3)\n"
            "pathlib.Path(args['--out']).write_text(pathlib.Path(args['--input-md']).read_text())\n"
            "print(json.dumps({'ok': True}))\n"))
        with mock.patch.dict(os.environ, {"PO_DEFAULT_PDF_DIR": str(self.root)}):
            self.together(*[lambda text=text: self.mod.tool_export_document(self.ctx, {
                "format": "pdf", "title": "Report", "markdown_content": text}) for text in ("one", "two")])
        self.assertEqual(sorted(p.read_text(encoding="utf-8") for p in self.root.glob("Report*.pdf")), ["one", "two"])

    def test_studio_runs_started_together_get_their_own_folders(self):
        data = self.root / "data.csv"
        data.write_text("a\n1\n", encoding="utf-8")
        self.backend_script("research_studio.py", "print(json.dumps({'ok': True, 'out': args['--out-dir']}))\n")
        starts = {
            "run_sop": {"sop": "paper_reading"},
            "data_analysis": {"action": "analyze", "file_path": str(data), "async_mode": False},
            "custom_skills": {"action": "run", "skill_id": "builtin-paper-reproduction", "prompt": "x"},
        }
        now = mock.Mock(wraps=self.mod.datetime)
        now.now.return_value = self.mod.datetime(2026, 12, 1, 12, 0, 0)
        for tool, args in starts.items():
            with self.subTest(tool), mock.patch.object(self.mod, "datetime", now):
                results = [getattr(self.mod, "tool_" + tool)(self.ctx, args) for _ in range(3)]
                self.assertEqual(len({r["out"] for r in results}), 3, "runs from the same second share a folder")

    def test_a_failed_env_write_keeps_the_keys(self):
        env_file = self.repo / ".env"
        env_file.write_text("OPENAI_API_KEY=keep-me\n", encoding="utf-8")
        with mock.patch.object(self.mod.os, "fsync", side_effect=OSError("disk full")), self.assertRaisesRegex(RuntimeError, "disk full"):
            self.mod._write_dotenv_values(env_file, {"PO_HOST_AGENT": "auto"})
        self.assertEqual(env_file.read_text(encoding="utf-8"), "OPENAI_API_KEY=keep-me\n")
        self.mod._write_dotenv_values(env_file, {"PO_HOST_AGENT": "auto"})
        self.assertEqual(self.mod._parse_dotenv(env_file), {"OPENAI_API_KEY": "keep-me", "PO_HOST_AGENT": "auto"})
        self.assertEqual([p.name for p in self.repo.iterdir() if "po-edit" in p.name], [])

    def test_a_locked_database_does_not_reset_the_settings(self):
        target = self.root / "papers"
        target.mkdir()
        with mock.patch.dict(os.environ, {"PAPER_ORCHESTRA_REPO": str(self.repo), "PAPER_ORCHESTRA_OUTPUT_ROOT": ""}):
            self.mod.tool_settings_and_setup(self.ctx, {"action": "update_settings", "output_root_dir": str(target)})
            with mock.patch.object(self.ctx, "connect", side_effect=sqlite3.OperationalError("database is locked")):
                self.ctx.refresh_runtime()
        self.assertEqual(self.ctx.output_root_dir, target)

    @unittest.skipIf(os.name == "nt", "stands in for ssh with a shell script")
    def test_remote_folder_expands_home_and_nothing_else(self):
        far = self.root / "far home"
        for name in ("project", "my proj", "it's"):
            (far / name).mkdir(parents=True)
        (self.root / ".ssh").mkdir()
        key = self.root / ".ssh" / "id_ed25519"
        key.write_text("key", encoding="utf-8")
        # Runs the remote command in a local shell with another home folder; no host is contacted.
        ssh = self.root / "ssh"
        ssh.write_text("#!/bin/sh\nfor last; do :; done\necho \"$*\" > \"$PO_TEST_ARGS\"\n"
                       "HOME=$PO_TEST_FAR; export HOME; cd \"$HOME\"; exec sh -c \"$last\"\n", encoding="utf-8")
        ssh.chmod(0o755)
        env = {"PO_TEST_FAR": str(far), "PO_TEST_ARGS": str(self.root / "args"), "HOME": str(self.root)}

        def run(work_dir):
            return self.mod.tool_compute_and_memory(self.ctx, {"action": "exec_ssh", "host_id": host, "command": "pwd -P", "work_dir": work_dir})

        with mock.patch.dict(os.environ, env), mock.patch.object(self.mod, "_which_tool", return_value=str(ssh)):
            host = self.mod.tool_compute_and_memory(self.ctx, {
                "action": "save_host", "alias": "gpu", "host": "gpu.invalid", "key_path": "~/.ssh/id_ed25519"})["host"]["id"]
            for work_dir, folder in (("~", far), ("~/", far), ("~/project", far / "project"), ("~/my proj", far / "my proj"),
                                     ("~/it's", far / "it's"), (str(far / "project"), far / "project")):
                self.assertEqual(run(work_dir)["stdout"].strip(), str(folder.resolve()), work_dir)
            self.assertIn(f"-i {key} ", (self.root / "args").read_text(encoding="utf-8"))  # ~ is this machine's home here
            for work_dir in ("~/x; touch PWNED", "~/$(touch PWNED)", "~/`touch PWNED`", "~$(touch PWNED)/x", "~/'; touch PWNED; '",
                             "~a b/; touch PWNED", "~/x\ntouch PWNED"):
                self.assertFalse(run(work_dir)["ok"], work_dir)
        self.assertEqual(list(self.root.rglob("PWNED")), [])

    # ---------- results

    def test_job_lists_are_short_and_status_is_complete(self):
        usage = {"totals": {"calls": 9}, "cost": {"currency": "CAD", "total": 1.5, "note": "x" * 500},
                 "by_model": [{"model": "m", "calls": 9}] * 5}
        good, bad = self.add_job("succeeded", 1, usage), self.add_job("failed", 2, usage)
        jobs = {j["job_id"]: j for j in self.mod.tool_job_manage(self.ctx, {"action": "list"})["jobs"]}
        self.assertEqual(jobs[good]["usage"], {"totals": {"calls": 9}, "cost": {"currency": "CAD", "total": 1.5}})
        self.assertEqual(jobs[good]["tail"], "")
        self.assertIn("the reason", jobs[bad]["tail"])
        full = self.mod.tool_job_manage(self.ctx, {"action": "status", "job_id": good})
        self.assertEqual(full["usage"], usage)
        self.assertIn("the reason", full["tail"])

    def test_the_workbench_reads_job_fields_that_exist(self):
        self.add_job("running", 1, {})
        job = self.mod.tool_job_manage(self.ctx, {"action": "list"})["jobs"][0]
        self.assertEqual((job["status"], job["alive"]), ("running", True))
        source = UI_SOURCE.read_text(encoding="utf-8")
        used = set(re.findall(r"\bj\.(\w+)", source))
        self.assertIn("status", used)
        self.assertEqual(used - set(job), set(), "fields the job views use but the server never sends")

    def test_polling_a_finished_job_closes_the_database(self):
        job_id = self.add_job("succeeded", 1, {})
        meta_file = self.root / "data" / "jobs" / job_id / "meta.json"
        meta_file.write_text(json.dumps({**json.loads(meta_file.read_text(encoding="utf-8")), "run_id": "r"}), encoding="utf-8")
        opened = []
        real = sqlite3.connect
        with mock.patch.object(self.mod.sqlite3, "connect", side_effect=lambda *a, **k: (opened.append(real(*a, **k)), opened[-1])[1]):
            self.mod.tool_job_manage(self.ctx, {"action": "status", "job_id": job_id})
        self.assertTrue(opened)
        for conn in opened:
            with self.assertRaisesRegex(sqlite3.ProgrammingError, "closed"):
                conn.execute("SELECT 1")

    def test_template_list_is_short_and_one_template_is_complete(self):
        for name in ("journal-a", "journal-b"):
            folder = self.repo / "templates" / name
            folder.mkdir(parents=True)
            (folder / "venue.json").write_text(json.dumps({
                "kind": "journal", "venue_name": name, "abstract_limit": "150 words", "section_order": ["Intro"],
                "writing_style": "w" * 900, "figure_style": "f" * 900}), encoding="utf-8")
        short = self.mod.tool_list_templates(self.ctx, {})
        self.assertEqual([t["name"] for t in short["templates"]], ["journal-a", "journal-b"])
        self.assertEqual(short["templates"][0]["abstract_limit"], "150 words")
        self.assertLess(len(json.dumps(short)), 1500)
        self.assertIn("name=<template>", short["detail"])
        one = self.mod.tool_list_templates(self.ctx, {"name": "journal-b"})["templates"]
        self.assertEqual([(t["name"], t["writing_style"], t["section_order"]) for t in one], [("journal-b", "w" * 900, ["Intro"])])
        resource = self.mod._read_resource(self.ctx, "paper-orchestra://templates")["contents"][0]["text"]
        self.assertEqual(len(json.loads(resource)["templates"][1]["figure_style"]), 900)
        with self.assertRaisesRegex(RuntimeError, "Template not found"):
            self.mod.tool_list_templates(self.ctx, {"name": "../journal-a"})

    def test_a_pdf_is_not_returned_as_text(self):
        run_dir = self.root / "run"
        run_dir.mkdir()
        (run_dir / "final_paper.pdf").write_bytes(b"%PDF-1.5\n" + os.urandom(200_000))
        (run_dir / "report.md").write_text("报告\n", encoding="utf-8")
        read = {"run_dir": str(run_dir), "action": "read_artifact"}
        with self.assertRaisesRegex(RuntimeError, "binary file"):
            self.mod.tool_inspect_run(self.ctx, {**read, "relative_path": "final_paper.pdf"})
        self.assertEqual(self.mod.tool_inspect_run(self.ctx, {**read, "relative_path": "report.md"})["content"], "报告\n")

    def test_a_workbench_server_that_dies_is_not_reported_as_started(self):
        script = self.root / "server.mjs"
        script.write_text("import sys\nsys.exit(int(open('code').read()))\n", encoding="utf-8")
        launch = {"action": "launch_workbench", "check_only": False}
        with mock.patch.object(self.mod, "_integration_paths", return_value={"liveWorkbenchServer": str(script)}), \
                mock.patch.object(self.mod, "_which_tool", return_value=sys.executable):
            (self.root / "code").write_text("1", encoding="utf-8")
            with self.assertRaisesRegex(RuntimeError, "stopped at once"):
                self.mod.tool_studio_bridge(self.ctx, launch)
            (self.root / "code").write_text("0", encoding="utf-8")
            self.assertTrue(self.mod.tool_studio_bridge(self.ctx, launch)["alreadyRunning"])


if __name__ == "__main__":
    unittest.main()
