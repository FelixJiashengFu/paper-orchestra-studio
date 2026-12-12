"""Offline cross-module contracts for the v1.5 MCP research workflows."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("mcp_research", ROOT / "shared/mcp_server/paper_orchestra_mcp.py")
m = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m)


class ResearchTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        env = mock.patch.dict(os.environ, {"PAPER_ORCHESTRA_DB": str(self.root / "test.db"),
                                           "PAPER_ORCHESTRA_PLUGIN_DATA": str(self.root / "plugin")})
        env.start()
        self.addCleanup(env.stop)
        self.ctx = m.RuntimeContext()

    def test_search_with_precise_decimal_terms_and_chinese(self):
        note = self.root / "lab notes.md"
        note.write_text("Experimental design.\n" * 90 + "溶剂效应 was measured at 1.25 mM.\n", encoding="utf-8")
        result = m.tool_evidence_search(self.ctx, {"files": [str(note), str(note)],
            "queries": ["溶剂效应 1.25", "1.2", "1.25 OR unknown"], "match": "all"})
        self.assertEqual(result["sources"][0]["sha256"], hashlib.sha256(note.read_bytes()).hexdigest())
        self.assertEqual(result["sources"][1]["duplicateOf"], "S1")
        matched, number, logical = result["results"]
        self.assertEqual(matched["status"], "candidate")
        hit = matched["hits"][0]
        self.assertIn("溶剂效应", hit["excerpt"])
        self.assertLessEqual(hit["lineStart"], 91)
        self.assertEqual(hit["lineEnd"], 91)
        self.assertEqual(number["status"], "no_match")
        self.assertEqual(logical["hits"], [])

    def test_numeric_sign_chemical_symbol_and_overlap(self):
        path = self.root / "chem.txt"
        path.write_text("paper " * 115 + "PLATINUM " + "paper " * 45 +
                        "The lead concentration was −1.2 mg/L. As was not measured.", encoding="utf-8")
        results = m.tool_evidence_search(self.ctx, {"files": [str(path)], "match": "all",
            "queries": ["platinum", "As concentration +1.2 mg/L", "As", "-1.2"]})["results"]
        self.assertEqual([len(r["hits"]) for r in results], [1, 0, 1, 1])

    def test_isolated_studio_directory_and_windows_executable(self):
        with mock.patch.dict(os.environ, {"PAPER_ORCHESTRA_DB": "",
                "PAPER_ORCHESTRA_STUDIO_DATA_DIR": str(self.root), "LOCALAPPDATA": str(self.root),
                "PAPER_ORCHESTRA_STUDIO_APP": ""}):
            self.assertEqual(self.ctx._find_db_path(self.root), self.root.resolve() / "paper_orchestra_studio.db")
            app = self.root / "PaperOrchestra Studio" / "paper-orchestra-desktop.exe"
            app.parent.mkdir()
            app.touch()
            with mock.patch.object(m.sys, "platform", "win32"):
                self.assertEqual(m._find_studio_app_path(self.ctx).resolve(), app.resolve())

    def test_minimal_sqlite_fallback(self):
        with mock.patch.object(m._evidence, "sqlite3") as db:
            db.OperationalError = sqlite3.OperationalError
            db.connect.return_value.execute.side_effect = sqlite3.OperationalError("no fts5")
            engine, hits = m._evidence._rank([["abc"], ["abc", "beta"]], [["abc", "beta"]], True)
        self.assertEqual((engine, hits), ("token-overlap", [[1]]))

    def test_import_then_search_library_pdf_without_reading_notes(self):
        pdf = self.root / "实验结果.pdf"
        pdf.write_bytes(b"%PDF fake")
        res = {"item": {"title": "Demo", "pdfPath": str(pdf), "arxivId": "test",
                        "abstractText": "Wrong dosage", "keyClaims": ["X"], "readStatus": "full_read",
                        "aiNotes": "not source evidence"}}
        with mock.patch.object(self.ctx, "run_json_tool", return_value=res):
            saved = m.tool_literature_library(self.ctx, {"action": "import_pdf", "pdf_path": str(pdf)})["savedItem"]
        self.assertEqual((saved["pdf_path"], saved["key_claims"], saved["read_status"]), (str(pdf), ["X"], "full_read"))
        with mock.patch.object(m._evidence, "_pdf", return_value={
            "pages": ["", "Observed solvation energy"], "pageCount": 2, "engine": "fake"
        }):
            result = m.tool_evidence_search(self.ctx, {"library_ids": [saved["id"], "missing"],
                                                      "queries": ["energy", "dosage"]})
        self.assertTrue(result["partial"])
        self.assertEqual(result["sources"][0]["emptyPages"], 1)
        self.assertEqual(result["results"][0]["hits"][0]["page"], 2)
        self.assertEqual(result["results"][1]["hits"], [])
        self.assertEqual(result["sources"][1]["status"], "unreadable")

    def test_bad_paths_limits_and_blank_text(self):
        path = self.root / "empty.txt"
        path.write_bytes(b"")
        for args in ({"queries": ["test"], "limit": 12}, {"queries": ["   "]},
                     {"queries": ["test"], "files": ["name"] * 25}):
            with self.assertRaises(ValueError):
                m.tool_evidence_search(self.ctx, {"files": [str(path)], **args})
        with self.assertRaisesRegex(RuntimeError, "sensitive"):
            m.tool_evidence_search(self.ctx, {"files": [str(self.root / ".ssh/private.txt")], "queries": ["abc"]})
        result = m.tool_evidence_search(self.ctx, {"files": [str(path)], "queries": ["abc"]})
        self.assertFalse(result["ok"])
        self.assertTrue(result["partial"])

    def test_skill_pins_do_not_expose_untrusted_content(self):
        skill = self.root / ".agents/skills/pubchem-database/SKILL.md"
        skill.parent.mkdir(parents=True)
        skill.write_text("untrusted body", encoding="utf-8")
        result = m._catalog.discover("chemistry", self.root)
        self.assertEqual(result["found"], 1)
        self.assertEqual(result["skills"][0]["copies"][0]["status"], "different")
        self.assertNotIn("untrusted body", str(result))
        with self.assertRaises(ValueError):
            m._catalog.discover("../../", self.root)
        for row in m._catalog.discover(home=self.root)["skills"]:
            self.assertTrue(set(row["studioTools"]) <= set(m.TOOL_MAP))
            self.assertRegex(row["expectedSha256"], "^[a-f0-9]{64}$")

    def test_desktop_bridge_wire_envelopes_and_legacy_clients(self):
        def rpc(method, reply):
            with mock.patch.object(m.socket, "create_connection") as connection:
                connection.return_value.__enter__.return_value.recv.return_value = json.dumps(reply).encode() + b"\n"
                return m._bridge_rpc({"port": 1, "token": "test"}, {"method": method})
        self.assertEqual(rpc("ping", {"result": {"connected": True, "bridgeVersion": 1}})["bridgeVersion"], 1)
        self.assertEqual(rpc("list_jobs", {"result": []}), {"jobs": []})
        self.assertEqual(rpc("submit", {"result": {"jobId": "J"}}), {"jobId": "J"})
        self.assertTrue(rpc("ping", {"ok": True})["ok"])
        for reply in ({"error": "busy"}, {"result": None}, {"ok": False}, []):
            with self.assertRaises(RuntimeError):
                rpc("ping", reply)

    def test_extension_manifest_and_bundled_research_actions(self):
        manifest = json.loads((ROOT / "claude-desktop/desktop-extension/manifest.json").read_text(encoding="utf-8"))
        self.assertEqual({t["name"] for t in manifest["tools"]}, set(m.TOOL_MAP) - {"po_ui_snapshot"})
        catalog = (ROOT / "shared/ui_src/tool-catalog.ts").read_text(encoding="utf-8")
        for name in ("po_citation_trail", "po_evidence_search", "po_prose_lint", "po_source_cleanup", "po_research_bundle"):
            self.assertIn(name, catalog)
            self.assertEqual(m.TOOL_MAP[name][1]["type"], "object")


if __name__ == "__main__":
    unittest.main()
