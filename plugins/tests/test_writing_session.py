"""Regression coverage for embedded editing and selection on a disposable database."""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from test_hardening_and_doc_parity import load_server


class WritingSessionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.m, self.ctx = load_server(tmp.name)
        self.ctx.repo_dir = Path(tmp.name)  # never touch a real project or provider
        (self.ctx.repo_dir / "paper_writing_cli.py").touch()
        self.long_text = "a🧪β文" * 5000
        self.a = self.project("create", title="A", idea_markdown=self.long_text, experimental_log_markdown="log")
        self.b = self.project("create", title="B", idea_markdown="idea")
        with self.ctx.connect() as conn:
            for i in range(28):
                pid = self.a["id"] if i == 0 else self.b["id"]
                conn.execute(
                    """INSERT INTO runs(id,project_id,status,current_stage,template_name,writer_model,
                    reflection_model,run_dir,started_at) VALUES (?,?,'failed','writing','acl','auto','auto',?,?)""",
                    (f"r{i}", pid, f"{tmp.name}/draft{i}", f"2026-01-{i+1:02d}"),
                )
                conn.execute("INSERT INTO run_logs(run_id,stage,line,created_at) VALUES (?,'writing',?,'2026')",
                             (f"r{i}", f"log{i}"))

    def project(self, action, **args):
        return self.m.tool_projects(self.ctx, {"action":action, **args})["project"]

    def snapshot(self, **args):
        with mock.patch.object(self.m, "tool_check_environment", return_value={}), \
                mock.patch.object(self.m, "_bridge_ping_safe", return_value={"online":False}):
            return self.m.tool_ui_snapshot(self.ctx, args)

    def test_selected_project_never_uses_another_projects_log(self):
        data = self.snapshot(project_id=self.a["id"], run_id="r27", run_dir="irrelevant")
        self.assertEqual(data["selectedRunId"], "r0")
        self.assertTrue(data["selectedRunDir"].endswith("/draft0"))
        self.assertEqual([x["line"] for x in data["runLogs"]], ["log0"])
        self.assertIn("r0", [r["id"] for r in data["runs"]])
        self.assertEqual(self.snapshot(run_id="r3")["selectedProject"]["id"], self.b["id"])
        empty = self.project("create", title="No runs")
        data = self.snapshot(project_id=empty["id"], run_id="r27")
        self.assertEqual((data["selectedRunId"],data["selectedRunDir"],data["runLogs"]), ("","",[]))
        self.assertIsNone(data["runSummary"])

    def test_old_project_is_still_addressable(self):
        for i in range(31):
            self.project("create", title=str(i))
        data = self.snapshot(run_id="r0")
        self.assertEqual(data["selectedProject"]["id"], self.a["id"])
        self.assertIn(self.a["id"], [p["id"] for p in data["projects"]])

    def test_snapshot_cannot_truncate_an_edit(self):
        pid = self.a["id"]
        preview = self.snapshot(project_id=pid)["selectedProject"]
        self.assertEqual(preview["preview_fields"], ["idea_markdown"])
        self.assertEqual(preview["field_lengths"]["idea_markdown"], len(self.long_text))
        with self.assertRaisesRegex(RuntimeError, "preview"):
            self.project("update", project_id=pid, title="B", expected_updated_at=self.a["updated_at"],
                         idea_markdown=preview["idea_markdown"])
        changed = self.project("update", project_id=pid, title="renamed", expected_updated_at=self.a["updated_at"])
        self.assertEqual(changed["idea_markdown"], self.long_text)
        with self.assertRaisesRegex(RuntimeError, "Conflict"):
            self.project("update", project_id=pid, expected_updated_at=self.a["updated_at"], idea_markdown="stale")
        with self.assertRaisesRegex(RuntimeError, "masked"):
            self.project("update", project_id=pid, expected_updated_at=changed["updated_at"], idea_markdown="***REDACTED***")
        self.project("update", project_id=pid, expected_updated_at=changed["updated_at"], idea_markdown="short")
        with self.ctx.connect() as conn:
            versions = conn.execute("SELECT idea,log FROM draft_versions WHERE project_id=?", (pid,)).fetchall()
            self.assertEqual([tuple(r) for r in versions], [(self.long_text, "log")])

    def test_old_review_does_not_create_run(self):
        with self.assertRaisesRegex(RuntimeError, "检查后有变动"):
            self.m.tool_start_paper_run(self.ctx, {"project_id":self.a["id"], "expected_updated_at":"old"})
        with self.ctx.connect() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM runs").fetchone()[0],28)
