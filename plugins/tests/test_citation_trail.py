"""No network or real manuscript needed. Run with unittest discovery."""

import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest import mock
from urllib.error import HTTPError
from urllib.parse import unquote

MODULE = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "po_citation_trail.py"
spec = importlib.util.spec_from_file_location("trail_test_module", MODULE)
trail = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trail)

A, B, X, Y, Z = ["10.1000/" + letter for letter in "abxyz"]


def edge(src, dst, oci="01-02"):
    return {"citing": "omid:br/01 doi:" + src, "cited": f"doi:{dst} openalex:W12", "oci": oci}


class CitationTrailTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.output = self.root / "exports" / "trail.json"
        patch = mock.patch.object(trail, "_fetch")
        self.fetch = patch.start()
        self.addCleanup(patch.stop)

    def test_direction_shared_ranking_dedup_and_full_export(self):
        self.fetch.side_effect = [
            ([edge(A, X), edge(A, X), edge(A, X, "03-04"), edge(A, B), edge(A, Z)], ""),
            ([edge(Y, A)], ""),
            ([edge(B, X)], ""),
            ([edge(Y, B), edge(Z, B), edge(A, B)], ""),
        ]
        result = trail.run({"dois": ["HTTPS://DOI.ORG/10.1000/A", "doi: " + B, A],
                            "library_dois": [Y], "limit": 1, "out_path": str(self.output)})
        self.assertEqual(result["status"], "ok")
        self.assertEqual(self.fetch.call_count, 4)
        self.assertEqual(result["candidateCount"], 3)
        self.assertEqual((result["sharedReferences"], result["sharedCitingPapers"]), (1, 1))
        self.assertEqual(result["localMatches"], 1)
        self.assertEqual(result["candidates"], [{"doi": X, "citedBySeeds": [A, B], "citesSeeds": [],
                                                 "connectedSeeds": 2, "inLibrary": False}])
        self.assertTrue(result["truncated"])
        self.assertEqual(len(result["edges"]), 3)
        self.assertEqual(result["edgeCount"], 7)
        exported = json.loads(self.output.read_text(encoding="utf-8"))
        self.assertEqual([v["doi"] for v in exported["candidates"]], [X, Y, Z])
        self.assertEqual(len(exported["edges"]), 7)
        self.assertEqual(exported["candidates"][1]["citesSeeds"], [A, B])
        self.assertEqual(exported["candidates"][2]["connectedSeeds"], 2)
        self.assertIn({"source": A, "target": X, "oci": ["01-02", "03-04"]}, exported["edges"])
        with self.assertRaises(ValueError):
            trail.run({"dois": [A], "out_path": str(self.output)})
        self.assertEqual(self.fetch.call_count, 4)

    def test_run_metadata_comparison_stays_local(self):
        out = self.root / "literature_agent_output"
        out.mkdir()
        refs = {"k1": {"doi": "doi:" + X}, "k2": {"doi": Y, "title": "private notes"}, "k3": {"doi": None}}
        (out / "references_meta.json").write_text(json.dumps(refs), encoding="utf-8")
        self.fetch.return_value = [edge(A, X)], ""
        result = trail.run({"dois": [A], "direction": "references", "run_dir": str(self.root)})
        self.assertEqual(result["library"], {"provided": True, "doiCount": 2, "skippedLocalRecords": 1})
        self.assertTrue(result["candidates"][0]["inLibrary"])
        self.assertEqual(result["metadata"]["status"], "not_requested")
        self.fetch.assert_called_once()
        self.assertEqual(self.fetch.call_args.args[0], "https://api.opencitations.net/index/v2/references/doi:" + A)
        self.assertNotIn(Y, json.dumps(result))
        self.assertNotIn("private notes", json.dumps(result))

    def test_enrichment_is_opt_in_bounded_and_joins_by_doi(self):
        works = [
            {"doi": "https://doi.org/" + X, "id": "https://openalex.org/W23", "title": "Paper X",
             "is_retracted": True, "is_pulled": False, "publication_year": 2001},
            {"doi": Z, "id": "https://openalex.org/W9", "title": "Unrequested"},
            {"doi": A, "id": "https://openalex.org/W7", "is_retracted": "false", "is_pulled": False},
        ]
        self.fetch.side_effect = [([edge(X, A), edge(Y, A)], ""), ({"results": works}, "")]
        with mock.patch.dict(os.environ, {"OPENCITATIONS_TOKEN": "index-token", "OPENALEX_API_KEY": "test-key"}):
            result = trail.run({"dois": [A], "direction": "citations", "limit": 1,
                                "library_dois": [Z], "enrich": True, "out_path": str(self.output)})
        self.assertEqual(self.fetch.call_args_list[0].args[1], "index-token")
        url, auth, _ = self.fetch.call_args.args
        self.assertEqual(auth, "Bearer test-key")
        self.assertIn("doi:" + A + "|" + X, unquote(url))
        self.assertNotIn(Y, unquote(url))
        self.assertNotIn(Z, unquote(url))
        self.assertIn("include_pulled=true", url)
        self.assertEqual(result["metadata"]["unverified"], [A])
        self.assertEqual(result["metadata"]["flagged"], [X])
        self.assertEqual(result["candidates"][0]["openAlex"]["title"], "Paper X")
        self.assertIsNone(result["seeds"][0]["openAlex"]["isRetracted"])
        self.assertEqual(result["status"], "partial")
        for secret in ("index-token", "test-key", "Unrequested"):
            self.assertNotIn(secret, self.output.read_text(encoding="utf-8") + json.dumps(result) + url)

    def test_missing_and_mismatched_edges_cannot_become_citations(self):
        self.fetch.return_value = ([{"citing": "doi:" + A, "cited": "omid:br/123"},
                                    edge(B, X), edge(A, A), edge(A, Y), {}], "")
        result = trail.run({"dois": [A], "direction": "references"})
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["edgeCount"], 1)
        self.assertEqual(result["candidates"][0]["doi"], Y)
        self.assertIsNone(result["candidates"][0]["inLibrary"])
        self.assertEqual((result["queries"][0]["skipped"], result["queries"][0]["malformed"]), (2, 2))

    def test_429_keeps_partial_graph_and_stops_further_index_calls(self):
        self.fetch.side_effect = [([edge(A, X)], ""), (None, "http_429")]
        result = trail.run({"dois": [A, B]})
        self.assertEqual(self.fetch.call_count, 2)
        self.assertTrue(result["ok"] and result["partial"])
        self.assertEqual(result["edgeCount"], 1)
        self.assertEqual(result["queries"][1]["reason"], "http_429")
        self.assertEqual(result["queries"][3]["reason"], "skipped_after_http_429")

    def test_failure_preserves_unknown_and_no_file(self):
        self.fetch.side_effect = [({"error": "index down"}, ""), (None, "request_failed")]
        result = trail.run({"dois": [A], "enrich": True, "out_path": str(self.output)})
        self.assertFalse(result["ok"])
        self.assertEqual(result["status"], "unverified")
        self.assertFalse(self.output.exists())
        self.assertEqual(self.fetch.call_count, 2)

    def test_metadata_failure_cannot_erase_graph(self):
        self.fetch.side_effect = [([edge(A, X)], ""), (None, "http_429")]
        result = trail.run({"dois": [A], "direction": "references", "enrich": True})
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["metadata"]["unverified"], [A, X])
        self.assertEqual(result["edgeCount"], 1)
        self.assertNotIn("openAlex", result["candidates"][0])

    def test_validation_happens_before_sending_any_doi(self):
        for args in ({"dois": []}, {"dois": [A] * 6}, {"dois": [A + "|10.1000/x"]},
                     {"dois": [A + "?secret"]}, {"dois": ["10.1000/../a"]}, {"dois": [A], "limit": True},
                     {"dois": [A], "enrich": "false"}, {"dois": [A], "run_dir": str(self.root)},
                     {"dois": [A], "direction": "wrong"}, {"dois": [A], "out_path": "out.bib"}):
            with self.subTest(args=args), self.assertRaises(ValueError):
                trail.run(args)
        self.fetch.assert_not_called()


class FetchTest(unittest.TestCase):
    @mock.patch.object(trail, "build_opener")
    def test_transport_does_not_echo_errors_or_follow_redirects(self, opener):
        request = opener.return_value.open
        request.side_effect = HTTPError("https://example.org/", 429, "private", {}, io.BytesIO())
        result = trail._fetch("https://example.org/", "private", time.monotonic() + 2)
        self.assertEqual(result, (None, "http_429"))
        self.assertIsNone(opener.call_args.args[0].redirect_request())
        self.assertNotIn("Authorization", request.call_args.args[0].headers)
        self.assertEqual(request.call_args.args[0].get_header("Authorization"), "private")

    @mock.patch.object(trail, "build_opener")
    def test_response_cap_bad_json_and_shared_deadline(self, opener):
        stream = opener.return_value.open.return_value.__enter__.return_value
        stream.read.side_effect = [b"invalid", b"a" * (trail._MAX_BYTES + 1)]
        for error in ("invalid_response", "response_too_large", "time_budget_exhausted"):
            deadline = 0 if error == "time_budget_exhausted" else time.monotonic() + 5
            self.assertEqual(trail._fetch("https://example.org/", "", deadline), (None, error))
        self.assertEqual(opener.call_count, 2)
