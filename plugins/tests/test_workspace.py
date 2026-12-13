"""Offline end-to-end checks for the workspace toolkit, using a disposable Studio database."""

import json
import tempfile
import unittest
from pathlib import Path

from test_hardening_and_doc_parity import load_server


class WorkspaceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.mod, cls.ctx = load_server(cls.tmp.name)
        with cls.ctx.connect() as conn:
            for i in range(3):
                conn.execute(
                    """INSERT INTO projects(id,title,template_name,writer_model,reflection_model,
                    plotting_model,image_model,created_at,updated_at,idea_markdown)
                    VALUES (?,?, 'cvpr2025','auto','auto','auto','auto','2025','2026','Draft')""",
                    (f"p{i}", f"Carbon study {i}"),
                )
                conn.execute(
                    """INSERT INTO runs(id,project_id,status,current_stage,template_name,writer_model,
                    reflection_model,run_dir,started_at,finished_at) VALUES (?, 'p0', ?, 'review','cvpr2025',
                    'auto','auto','/inaccessible','2026-03-01T09:00:00Z',?)""",
                    (
                        f"r{i}",
                        ("running", "failed", "succeeded")[i],
                        None if i == 0 else "2026-03-01T09:00:35+00:00",
                    ),
                )
                conn.execute(
                    """INSERT INTO library_items(id,project_id,title,year,authors,doi,pdf_path,created_at,
                    updated_at,tags_json,read_status) VALUES(?, 'p0', ?,?, 'Smith', ?,?, '2024','2024',?,?)""",
                    (
                        f"l{i}",
                        ("Carbon oxide", "Carbon oxide!", "Oxide samples")[i],
                        2020 + i,
                        ("10.1234/abc", "https://doi.org/10.1234/ABC", "")[i],
                        "x" if i == 0 else "",
                        '["晶体"]' if i != 2 else "bad-json",
                        "unread" if i != 1 else "read",
                    ),
                )

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def call(self, name, **kwargs):
        reply = self.mod._handle_request(
            self.ctx,
            {"id": 1, "method": "tools/call", "params": {"name": "po_" + name, "arguments": kwargs}},
            model_only=True,
        )
        result = reply["result"]
        self.assertFalse(result["isError"], result["content"][0]["text"][:200])
        self.assertTrue(result["structuredContent"]["ok"])
        return result["structuredContent"]

    def test_counts_search(self):
        result = self.call("workspace_overview")
        self.assertEqual(result["counts"]["projects"], 3)
        self.assertEqual(result["activity"][0], {"day": "2026-03-01", "total": 3, "failed": 1, "succeeded": 1})
        self.assertEqual(
            self.call("workspace_search", query="CARBON study", scope="projects", limit=2)["total"], 3
        )
        self.assertEqual(self.call("workspace_search", query="failed", scope="runs")["results"][0]["id"], "r1")
        self.assertEqual(self.call("workspace_search", query="%_")["total"], 0)

    def test_projects_runs(self):
        self.assertEqual(self.call("project_readiness", project_id="p0")["linkedReferences"], 3)
        diff = self.call("run_compare", run_ids=["r0", "r2"])["differences"]
        self.assertEqual(diff["elapsedSeconds"], [None, 35.0])
        self.assertNotIn("template_name", diff)
        for ids in (["r0", "r0"], ["r1", "missing"], ["r1"], "abc"):
            with self.assertRaises(ValueError):
                self.mod._workspace.run_compare(self.ctx, {"run_ids": ids})

    def test_library_signals(self):
        result = self.call("library_audit")
        self.assertEqual(result["duplicateGroups"], 2)
        self.assertEqual(result["missing"]["doi"], 1)
        net = self.call("library_network")
        self.assertEqual(net["nodes"][0]["papers"], 3)
        self.assertTrue(any(e["papers"] == 2 and "晶体" in e.values() for e in net["edges"]))
        self.assertEqual(self.call("reading_queue", query="carbon")["results"][0]["id"], "l0")
        self.assertEqual(self.call("library_audit", folder="empty")["scanned"], 0)

    def test_outline(self):
        result = self.call("manuscript_outline", text="# Results\n### Details\nTODO 补充\n```\n# skip\n```")
        self.assertEqual(result["sectionCount"], 2)
        self.assertEqual([f["line"] for f in result["flags"]], [2, 3])

    def test_citations(self):
        result = self.call(
            "citation_crosscheck",
            text="\\citep[Eq. 1]{A,B} % \\cite{ignore}\n[@C; @A]",
            bibtex="@article{A,\n@book{A,\n@misc{C,\n@article{D,",
        )
        self.assertEqual(result["missing"], [{"key": "B", "lines": [1]}])
        self.assertEqual(result["unused"], ["D"])
        self.assertEqual(result["duplicate"], [{"key": "A", "lines": [1, 2]}])
        self.assertEqual(self.call("citation_crosscheck", text="\\nocite{*}", bibtex="@book{A,")["unusedCount"], 0)

    def test_revision_checks(self):
        pair = {"before": "Results\n0.2 eV, 5%, 1.2e-3 M", "after": "Results\n0.2 eV, 7%, 1.2e-3 M"}
        self.assertEqual(self.call("revision_diff", **pair)["changes"][0]["beforeLine"], 2)
        numbers = self.call("numeric_changes", **pair)
        self.assertEqual({(item["value"], item["unit"]) for item in numbers["changes"]}, {("5", "%"), ("7", "%")})
        matrix = self.call(
            "review_matrix",
            comments="R1 | details\nR2 | clarity\nR3 | graphs",
            responses="R1 | see Fig. 2\nR3 | fixed\nR0 | unmatched",
        )
        self.assertEqual(matrix["counts"], {"locator_present": 1, "unanswered": 1, "check_locator": 1})
        self.assertEqual(matrix["unmatched"], ["R0"])

    def test_table(self):
        result = self.call("table_profile", table='a,b\n1,"x,y"\n1,"x,y"\nNA,a\n3,z\n1', delimiter="comma")
        self.assertEqual(result["duplicateRows"], 1)
        self.assertEqual(result["skippedRecords"], [6])
        self.assertEqual(result["columns"][0]["missing"], 1)
        self.assertEqual(result["columns"][0]["median"], 1)
        with self.assertRaises(ValueError):
            self.mod._workspace.table_profile(None, {"table": "x,x\n1,2"})

    def test_quantities_and_limits(self):
        changes = self.call("numeric_changes", before="浓度12 mM，位移870 cm⁻¹", after="浓度12 µM，位移870 cm⁻¹")
        self.assertEqual({c["unit"] for c in changes["changes"]}, {"mM", "µM"})
        self.assertTrue(self.call("revision_diff", before="test\n" * 180, after="ok")["truncated"])

    def test_contract(self):
        tools = self.mod._workspace.TOOLS
        self.assertEqual(len({t[0] for t in tools}), 13)
        self.assertEqual(len(self.mod.TOOL_MAP), 43)
        self.assertEqual(len(self.mod.PROMPTS), 8)
        for name in self.mod._workspace.PROMPT_GUIDES:
            self.assertTrue(self.mod._get_prompt(name, {})["messages"])
        for uri in ("workspace", "analysis-tools"):
            res = self.mod._read_resource(self.ctx, "paper-orchestra://" + uri)
            self.assertTrue(json.loads(res["contents"][0]["text"]))

    def test_offline_map_only_exports_selected_metadata_and_never_overwrites(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "workspace.html"
            self.call("export_document", action="workspace", out_path=str(target))
            content = target.read_text(encoding="utf-8")
            self.assertNotIn("__PO_REPORT_DATA__", content)
            self.assertNotIn("Carbon study 1", content)
            self.assertNotIn("/inaccessible", content)
            self.assertIn("P01", content)
            self.assertIn("Content-Security-Policy", content)
            with self.assertRaises(FileExistsError):
                self.mod.tool_export_document(self.ctx, {"action": "workspace", "out_path": str(target)})
            self.assertEqual(content, target.read_text(encoding="utf-8"))
            labeled = target.with_name("named.html")
            self.call("export_document", action="workspace", out_path=str(labeled), include_titles=True)
            self.assertIn("Carbon study 1", labeled.read_text(encoding="utf-8"))

    def test_export_escapes_embedded_script_tags(self):
        import unittest.mock

        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "safe.html"
            attack = "</script><script>bad()</script>"
            with unittest.mock.patch.object(
                self.mod._workspace, "report_data", return_value={"counts": {}, "title": attack}
            ):
                self.call("export_document", action="workspace", out_path=str(target), include_titles=True)
            self.assertNotIn(attack, target.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
