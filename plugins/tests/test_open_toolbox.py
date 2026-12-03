"""Offline tests for the open-source toolbox actions of po_revision_toolkit.

ChkTeX is a stand-in script, GROBID is a small local HTTP server answering
with TEI, and the DOI / Unpaywall lookups are patched: nothing leaves the machine.

    python3 -m unittest discover -s plugins/tests -v
"""

import http.server
import importlib.util
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import threading
import unittest
from unittest import mock

SERVER = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "paper_orchestra_mcp.py"

FAKE_CHKTEX = """#!/bin/sh
printf 'main.tex\\t3\\t7\\t8\\tWarning\\tWrong length of dash may have been used.\\n'
printf 'main.tex\\t5\\t2\\t8\\tWarning\\tWrong length of dash may have been used.\\n'
printf 'sec.tex\\t1\\t9\\t10\\tError\\tSolo `}'"'"' found.\\n'
"""

TEI = """<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
 <teiHeader><fileDesc><titleStmt><title level="a" type="main">Onset of Subdiffusion</title></titleStmt>
  <sourceDesc><biblStruct><analytic>
   <author><persName><forename type="first">Ada</forename><surname>Lovelace</surname></persName></author>
  </analytic></biblStruct></sourceDesc></fileDesc>
  <profileDesc><abstract><p>We study dephasing.</p></abstract></profileDesc></teiHeader>
 <text><back><div type="references"><listBibl>
  <biblStruct xml:id="b0"><analytic><title level="a" type="main">Analyticity breaking</title>
    <author><persName><forename>S</forename><surname>Aubry</surname></persName></author>
    <idno type="DOI">10.1000/aubry.1980</idno></analytic>
   <monogr><title level="j">Ann. Israel Phys. Soc</title><imprint><date type="published" when="1980"/></imprint></monogr>
   <note type="raw_reference">S. Aubry, Ann. Israel Phys. Soc. 3, 133 (1980).</note></biblStruct>
  <biblStruct xml:id="b1"><monogr><title level="m">A Book</title>
    <author><persName><surname>Abanin</surname></persName></author>
    <imprint><date>2019</date></imprint></monogr></biblStruct>
 </listBibl></div></back></text>
</TEI>"""


class _Grobid(http.server.BaseHTTPRequestHandler):
    seen = []

    def log_message(self, *args):  # noqa: D401 - silence
        pass

    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"true")

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        _Grobid.seen.append((self.path, self.headers.get("Content-Type", ""), body))
        self.send_response(200)
        self.send_header("Content-Type", "application/xml")
        self.end_headers()
        self.wfile.write(TEI.encode("utf-8"))


@unittest.skipIf(sys.platform.startswith("win"), "the stand-in ChkTeX is a POSIX script")
class OpenToolboxTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.bin = root / "bin"
        self.bin.mkdir()
        self.run_dir = root / "run"
        (self.run_dir / "latex_writeup").mkdir(parents=True)
        (self.run_dir / "latex_writeup" / "main.tex").write_text(
            "\\documentclass{article}\n\\begin{document}\nPages 1-3 - see.\n\\input{sec}\n\\end{document}\n", encoding="utf-8")
        (self.run_dir / "latex_writeup" / "sec.tex").write_text("A solo }\n", encoding="utf-8")
        env = {"PAPER_ORCHESTRA_PLUGIN_DATA": str(root / "data"), "PAPER_ORCHESTRA_DB": str(root / "data" / "t.db"),
               "HOME": str(root), "GROBID_URL": "", "UNPAYWALL_EMAIL": "", "NO_PROXY": "127.0.0.1,localhost"}
        self.patch = mock.patch.dict(os.environ, env)
        self.patch.start()
        spec = importlib.util.spec_from_file_location("po_mcp_toolbox_test", SERVER)
        self.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.mod)
        self.path = mock.patch.object(self.mod, "_enriched_path", lambda: str(self.bin) + os.pathsep + "/usr/bin" + os.pathsep + "/bin")
        self.path.start()
        self.ctx = self.mod.RuntimeContext()
        self.ctx.dotenv_vars = {}

    def tearDown(self):
        self.path.stop()
        self.patch.stop()
        self.tmp.cleanup()

    def call(self, **args):
        return self.mod.tool_revision_toolkit(self.ctx, args)

    def add_chktex(self):
        path = self.bin / "chktex"
        path.write_text(FAKE_CHKTEX, encoding="utf-8")
        path.chmod(path.stat().st_mode | stat.S_IEXEC)

    def test_status_lists_every_tool_with_licence_and_install_step(self):
        self.add_chktex()
        with mock.patch.object(self.mod, "_grobid_alive", lambda url, timeout=2.5: False):
            out = self.call(action="toolbox_status")
        rows = {r["name"]: r for r in out["tools"]}
        self.assertTrue(rows["chktex"]["available"])
        self.assertFalse(rows["grobid"]["available"])
        self.assertFalse(rows["unpaywall"]["available"])  # no contact email configured
        self.assertTrue(rows["crossref-doi"]["available"])
        for row in rows.values():
            self.assertTrue(row["license"] and row["install"] and row["adds"], row)
        self.assertIn("marker", out["missing"])

    def test_latex_lint_groups_issues(self):
        with self.assertRaises(RuntimeError) as err:
            self.call(action="latex_lint", run_dir=str(self.run_dir))
        self.assertIn("tlmgr install chktex", str(err.exception))
        self.add_chktex()
        out = self.call(action="latex_lint", run_dir=str(self.run_dir))
        self.assertEqual((out["ran"], out["issueCount"], out["errors"]), (["chktex"], 3, 1))
        self.assertEqual(out["summary"][0]["count"], 2)
        self.assertEqual(out["summary"][0]["firstAt"], "main.tex:3")
        self.assertEqual(out["issues"][2]["file"], "sec.tex")

    def test_doi_to_bibtex_never_fills_in_a_failed_lookup(self):
        def fake_get(url, headers, timeout):
            self.assertEqual(headers["Accept"].split(";")[0], "application/x-bibtex")
            if url.endswith("10.1000/good.1"):
                return "@article{Lovelace_1843, title={Notes}, doi={10.1000/good.1}}"
            raise OSError("HTTP Error 404: Not Found")

        out_path = Path(self.tmp.name) / "refs" / "new.bib"
        with mock.patch.object(self.mod, "_http_get_text", fake_get):
            out = self.call(action="doi_to_bibtex", dois="https://doi.org/10.1000/good.1, 10.1000/missing.2",
                            out_path=str(out_path))
        self.assertEqual((out["requested"], out["found"], out["unverified"]), (2, 1, ["10.1000/missing.2"]))
        self.assertEqual(out["results"][0]["bibKey"], "Lovelace_1843")
        self.assertNotIn("bibtex", out["results"][1])
        self.assertEqual(out_path.read_text(encoding="utf-8").count("@article"), 1)
        with mock.patch.object(self.mod, "_http_get_text", fake_get), self.assertRaises(RuntimeError):
            self.call(action="doi_to_bibtex", dois=["10.1000/good.1"], out_path=str(out_path))  # no silent overwrite

    def test_open_access_needs_an_email_and_reports_unknown_as_unknown(self):
        with self.assertRaises(RuntimeError) as err:
            self.call(action="open_access", dois=["10.1000/a"])
        self.assertIn("UNPAYWALL_EMAIL", str(err.exception))
        urls = []

        def fake_get(url, headers, timeout):
            urls.append(url)
            if "10.1000/a" in url:
                return json.dumps({"is_oa": True, "oa_status": "green", "title": "T", "year": 2024,
                                   "best_oa_location": {"url_for_pdf": "https://repo.example/t.pdf",
                                                        "license": "cc-by", "host_type": "repository"}})
            if "10.1000/b" in url:
                return json.dumps({"is_oa": False, "oa_status": "closed", "best_oa_location": None})
            raise OSError("timed out")

        with mock.patch.object(self.mod, "_http_get_text", fake_get):
            out = self.call(action="open_access", dois=["10.1000/a", "10.1000/b", "10.1000/c"], email="me@example.org")
        self.assertEqual((out["open"], out["closed"], out["unverified"]), (1, 1, ["10.1000/c"]))
        self.assertEqual(out["results"][0]["pdfUrl"], "https://repo.example/t.pdf")
        self.assertTrue(all("email=me@example.org" in u and u.startswith("https://api.unpaywall.org/v2/") for u in urls))

    def test_grobid_references_from_a_local_server(self):
        _Grobid.seen.clear()
        httpd = http.server.HTTPServer(("127.0.0.1", 0), _Grobid)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        pdf = Path(self.tmp.name) / "paper.pdf"
        pdf.write_bytes(b"%PDF-1.4 fake")
        try:
            url = f"http://127.0.0.1:{httpd.server_address[1]}"
            with mock.patch.dict(os.environ, {"GROBID_URL": url}):
                self.assertTrue(self.mod._grobid_alive(url))
                out = self.call(action="grobid_references", pdf_path=str(pdf), out_path=str(pdf.with_suffix(".tei.xml")))
        finally:
            httpd.shutdown()
            httpd.server_close()
        self.assertEqual((out["title"], out["authors"], out["referenceCount"], out["withDoi"]),
                         ("Onset of Subdiffusion", ["Ada Lovelace"], 2, 1))
        first, second = out["references"]
        self.assertEqual((first["title"], first["authors"], first["year"], first["doi"], first["venue"]),
                         ("Analyticity breaking", ["S Aubry"], "1980", "10.1000/aubry.1980", "Ann. Israel Phys. Soc"))
        self.assertIn("133 (1980)", first["raw"])
        self.assertEqual((second["title"], second["year"]), ("A Book", "2019"))
        path, ctype, body = _Grobid.seen[0]
        self.assertEqual(path, "/api/processFulltextDocument")
        self.assertIn("multipart/form-data", ctype)
        self.assertIn(b"%PDF-1.4 fake", body)
        self.assertTrue(pdf.with_suffix(".tei.xml").is_file())

    def test_grobid_refuses_a_remote_server_unless_allowed(self):
        pdf = Path(self.tmp.name) / "paper.pdf"
        pdf.write_bytes(b"%PDF-1.4 fake")
        with mock.patch.dict(os.environ, {"GROBID_URL": "https://grobid.example.org"}):
            with self.assertRaises(RuntimeError) as err:
                self.call(action="grobid_references", pdf_path=str(pdf))
        self.assertIn("allow_remote", str(err.exception))


if __name__ == "__main__":
    unittest.main()
