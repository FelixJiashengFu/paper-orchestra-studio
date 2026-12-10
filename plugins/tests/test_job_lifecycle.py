"""Offline regression checks for MCP background runs and the shared Studio DB."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

from test_hardening_and_doc_parity import load_server


class JobLifecycleTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.mod, self.ctx = load_server(str(self.root / "data"))
        self.repo = self.root / "backend"
        (self.repo / "templates" / "cvpr2025").mkdir(parents=True)
        self.cli = self.repo / "paper_writing_cli.py"
        self.ctx.repo_dir = self.repo
        self.ctx.output_root_dir = self.root / "runs"
        self.project_id = self.mod.tool_projects(self.ctx, {
            "action": "create", "title": "Paper", "idea_markdown": "Research idea",
            "experimental_log_markdown": "Experiment log", "plotting_model": "test-plotter",
            "image_model": "test-image", "plotting_max_critic_rounds": 5,
        })["project"]["id"]

    def wait_for_result(self, job_id):
        deadline = time.monotonic() + 10
        proc = self.ctx.job_processes.get(job_id)
        while time.monotonic() < deadline:
            if proc is None or proc.poll() is not None:
                return self.mod.tool_job_manage(self.ctx, {"action": "status", "job_id": job_id})
            time.sleep(0.05)
        self.fail(f"Background job did not exit: {job_id}")

    def read_run(self, run_id):
        with self.ctx.connect() as conn:
            return dict(conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone())

    def test_exit_is_persisted_and_retry_keeps_options(self):
        self.cli.write_text("raise SystemExit(7)\n", encoding="utf-8")
        start = self.mod.tool_start_paper_run(self.ctx, {
            "project_id": self.project_id, "research_cutoff": "2026-12",
            "step_model_overrides": {"outline": "test-outline"},
        })
        run_dir = Path(start["run_dir"])
        (run_dir / "final_paper.pdf").write_bytes(b"old draft left behind")
        old_job = self.wait_for_result(start["job_id"])
        self.assertEqual((old_job["status"], old_job["exit_code"]), ("failed", 7))
        self.assertEqual(self.read_run(start["run_id"])["status"], "failed")
        self.assertEqual(self.read_run(start["run_id"])["exit_code"], 7)

        self.cli.write_text(
            "import json, os, sys, time\n"
            "print(json.dumps([sys.argv, os.environ['PO_TASK_MODEL_OUTLINE']]), flush=True)\n"
            "time.sleep(0.4)\n", encoding="utf-8",
        )
        restarted = self.mod.tool_projects(self.ctx, {"action": "resume_run", "run_id": start["run_id"]})
        self.mod.tool_job_manage(self.ctx, {"action": "status", "job_id": start["job_id"]})
        self.assertEqual(self.read_run(start["run_id"])["status"], "running")
        result = self.wait_for_result(restarted["job_id"])
        self.assertEqual((result["status"], result["exit_code"]), ("succeeded", 0))
        args, outline = json.loads(result["tail"].splitlines()[-1])
        for flag, expected in (("--plotting_model_name", "test-plotter"),
                               ("--image_model_name", "test-image"),
                               ("--plotting_max_critic_rounds", "5"),
                               ("--research_cutoff", "2026-12")):
            self.assertEqual(args[args.index(flag) + 1], expected)
        self.assertEqual(outline, "test-outline")

    def test_resume_launch_error_preserves_previous_run(self):
        self.cli.write_text("raise SystemExit(7)\n", encoding="utf-8")
        start = self.mod.tool_start_paper_run(self.ctx, {"project_id": self.project_id})
        self.wait_for_result(start["job_id"])
        previous = self.read_run(start["run_id"])
        def failed_launch(*args, run_id, job_id, **kwargs):
            with self.ctx.connect() as conn:
                claimed = conn.execute("SELECT job_id FROM mcp_run_attempts WHERE run_id = ?", (run_id,)).fetchone()
            self.assertEqual(claimed["job_id"], job_id)
            raise OSError("launch failed")

        with mock.patch.object(self.mod, "_spawn_background_job", side_effect=failed_launch):
            with self.assertRaisesRegex(OSError, "launch failed"):
                self.mod.tool_projects(self.ctx, {"action": "resume_run", "run_id": start["run_id"]})
        self.assertEqual(self.read_run(start["run_id"]), previous)

    def test_run_finishes_after_stdio_host_has_disconnected(self):
        self.cli.write_text("import time\ntime.sleep(0.4)\nraise SystemExit(3)\n", encoding="utf-8")
        response = subprocess.run(
            [sys.executable, self.mod.__file__], capture_output=True, text=True, encoding="utf-8", check=True,
            timeout=10, env={**os.environ, "PAPER_ORCHESTRA_PLUGIN_DATA": str(self.ctx.data_dir),
                             "PAPER_ORCHESTRA_REPO": str(self.repo), "PAPER_ORCHESTRA_DB": str(self.ctx.db_path),
                             "PAPER_ORCHESTRA_OUTPUT_ROOT": str(self.ctx.output_root_dir)},
            input=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {
                "name": "po_start_paper_run", "arguments": {"project_id": self.project_id},
            }}) + "\n",
        )
        start = json.loads(response.stdout)["result"]["structuredContent"]
        deadline = time.monotonic() + 10
        run = self.read_run(start["run_id"])
        while time.monotonic() < deadline and run["status"] == "running":
            time.sleep(0.05)
            run = self.read_run(start["run_id"])
        self.assertEqual((run["status"], run["exit_code"]), ("failed", 3))

    def test_stop_cancels_and_keeps_finished_outcome(self):
        self.cli.write_text("import time\ntime.sleep(30)\n", encoding="utf-8")
        start = self.mod.tool_start_paper_run(self.ctx, {"project_id": self.project_id})
        with self.assertRaisesRegex(RuntimeError, "running job"):
            self.mod.tool_projects(self.ctx, {"action": "delete", "project_id": self.project_id})
        self.mod.tool_job_manage(self.ctx, {"action": "stop", "job_id": start["job_id"]})
        stopped = self.wait_for_result(start["job_id"])
        self.assertEqual(stopped["status"], "stopped")
        self.assertEqual(self.read_run(start["run_id"])["status"], "cancelled")
        self.assertEqual(self.mod.tool_job_manage(self.ctx, {"action": "stop", "job_id": start["job_id"]}), stopped)

    def test_project_lock_is_checked_at_write_time(self):
        fetch = self.mod._fetch_project
        with self.ctx.connect() as conn:
            read = fetch(conn, self.project_id)

        def concurrent_update(conn, project_id):
            project = fetch(conn, project_id)
            with self.ctx.connect() as other:
                other.execute("UPDATE projects SET title = ?, updated_at = ? WHERE id = ?",
                              ("Concurrent title", "2026-12-10T01:00:00Z", self.project_id))
            return project

        with mock.patch.object(self.mod, "_fetch_project", side_effect=concurrent_update):
            with self.assertRaisesRegex(RuntimeError, "Conflict"):
                self.mod.tool_projects(self.ctx, {"action": "update", "project_id": self.project_id,
                                                 "title": "Stale edit", "expected_updated_at": read["updated_at"]})
        current = self.mod.tool_projects(self.ctx, {"action": "get", "project_id": self.project_id})
        self.assertEqual(current["project"]["title"], "Concurrent title")

    def test_windows_prefers_the_desktop_local_database(self):
        local = self.root / "Local"
        roaming = self.root / "Roaming"
        for folder in (local, roaming):
            (folder / "com.paperorchestra.studio").mkdir(parents=True)
        env = {"PAPER_ORCHESTRA_DB": "", "LOCALAPPDATA": str(local), "APPDATA": str(roaming)}
        with mock.patch.dict(os.environ, env), mock.patch.object(self.mod.sys, "platform", "win32"):
            result = self.ctx._find_db_path(self.root)
        self.assertEqual(result, local / "com.paperorchestra.studio" / "paper_orchestra_studio.db")


if __name__ == "__main__":
    unittest.main()
