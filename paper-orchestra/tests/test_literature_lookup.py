"""How the literature agent looks its candidate papers up.

The lookups were one after the other, and asked Semantic Scholar again (at one
request a second) for papers it had just returned in full; a title proposed by
several searches was looked up several times; Chinese titles all had the same
key, so one of them was kept.
"""

import json
import os
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import methods.agents.literature_review_agent as L  # noqa: E402
from utils import scholar_utils as S  # noqa: E402


def record(title, abstract="An abstract.", source="semantic_scholar"):
    return {"title": title, "authors": [{"name": "Ada Lovelace"}], "year": 2023, "venue": "V",
            "abstract": abstract, "citationCount": 1, "publicationDate": "2023-05-01", "source": source}


class LookupTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for name in ("idea.md", "log.md", "template.tex", "guidelines.md"):
            with open(os.path.join(tmp.name, name), "w", encoding="utf-8") as f:
                f.write("text")
        self.out = os.path.join(tmp.name, "out")
        self.agent = L.HybridLiteratureAgent(
            *(os.path.join(tmp.name, n) for n in ("idea.md", "log.md", "template.tex", "guidelines.md")),
            output_dir=self.out, max_workers=3)
        self.log = []
        for target, name, value in (
            (self.agent, "_safe_print", self.log.append),
            (L, "resolve_task_model", lambda model, task: "fake:model"),
            (L, "enabled_sources", lambda: ["semantic_scholar"]),
        ):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def execute(self, found, lookup):
        """Runs phase 1 for {search focus: its candidates}; returns the registry."""
        registry = {}
        tasks = [{"section": f"S {focus}", "focus": focus} for focus in found]
        with mock.patch.object(self.agent, "_discover_candidates", lambda task, *a: found[task["focus"]]), \
                mock.patch.object(L, "enrich_lookup", side_effect=lookup) as enrich:
            self.agent._execute_tasks_in_parallel(tasks, {}, registry, set(), "2025-01")
        self.lookups = [call.args[0] for call in enrich.call_args_list]
        return registry

    def test_a_title_proposed_twice_is_looked_up_once(self):
        cands = [{"title": "Unknown Paper", "year": 2023, "reason": "r"}]
        registry = self.execute({"a": cands, "b": [{"title": "Unknown paper.", "year": 2023}], "c": cands},
                                lambda *a: None)
        self.assertEqual(self.lookups, ["Unknown Paper"])
        self.assertEqual(registry, {})

    def test_semantic_scholar_hits_are_not_asked_for_again(self):
        hits = [record("Paper One"), record("Paper Two", abstract=None)]
        answer = {"parsed_response": {"queries": ["one query"]}}
        with mock.patch.object(L, "call_llm_with_text_prompt", return_value=answer), \
                mock.patch.object(L, "s2_keyword_search", return_value=hits):
            cands = self.agent._discover_candidates_via_scholar_apis({"focus": "f", "context": "c"}, "p", "2025-01")
        registry = self.execute({"f": cands}, lambda title, *a: record(title))
        # The hit without an abstract is still looked up: another record may have one.
        self.assertEqual(self.lookups, ["Paper Two"])
        self.assertEqual([p.title for p in registry.values()], ["Paper One", "Paper Two"])
        self.assertEqual(registry["paperone"].reason, "Semantic Scholar match for query: one query")

    def test_lookups_overlap_but_register_in_task_order(self):
        together = threading.Barrier(3)

        def lookup(title, *args):
            together.wait(timeout=5)  # breaks (and leaves the papers out) unless three run at once
            time.sleep({"Alpha": 0.2, "Beta": 0.1}.get(title, 0))
            return record(title)

        found = {name: [{"title": name, "year": 2023}] for name in ("Alpha", "Beta", "Gamma")}
        registry = self.execute(found, lookup)
        self.assertEqual([p.title for p in registry.values()], ["Alpha", "Beta", "Gamma"])

    def test_the_first_task_keeps_a_paper_whichever_search_ends_first(self):
        def discover(task, *args):
            time.sleep(0.2 if task["focus"] == "slow" else 0)
            return [{"title": "Shared", "year": 2023}]

        registry = {}
        with mock.patch.object(self.agent, "_discover_candidates", discover), \
                mock.patch.object(L, "enrich_lookup", side_effect=lambda title, *a: record(title)):
            self.agent._execute_tasks_in_parallel(
                [{"section": "First", "focus": "slow"}, {"section": "Second", "focus": "fast"}],
                {}, registry, set(), "2025-01")
        self.assertEqual(registry["shared"].found_in_section, "First")

    def test_chinese_titles_are_different_papers(self):
        titles = ["基于深度学习的视频理解综述", "分子动力学势函数研究进展", "Обзор методов"]
        registry = self.execute({"a": [{"title": t, "year": 2023} for t in titles]}, lambda title, *a: record(title))
        self.assertEqual([p.title for p in registry.values()], titles)

    def test_many_papers_with_one_key_stay_valid_bibtex(self):
        registry = self.execute({"a": [{"title": "论文" + chr(0x4E00 + i), "year": 2023} for i in range(30)]},
                                lambda title, *a: record(title))
        papers = list(registry.values())
        self.agent._generate_bibtex(papers)
        keys = [p.citation_key for p in papers]
        self.assertEqual(len(set(keys)), 30)
        self.assertEqual(keys[1:3] + keys[26:28], [f"{keys[0]}{s}" for s in ("a", "b", "z", "27")])
        for key in keys:
            self.assertRegex(key, r"^[A-Za-z0-9]+$")  # after "z" came "{"

    def test_failures_are_reported(self):
        def broken(task, *args):
            raise RuntimeError("quota exceeded")

        with mock.patch.object(self.agent, "_discover_candidates", broken):
            self.agent._execute_tasks_in_parallel([{"section": "S", "focus": "topic"}], {}, {}, set(), "2025-01")
        self.assertTrue(any("quota exceeded" in line for line in self.log), self.log)

        def broken_lookup(*args):
            raise ValueError("unreadable answer")

        self.assertEqual(self.execute({"a": [{"title": "Some Paper", "year": 2023}]}, broken_lookup), {})
        self.assertTrue(any("Some Paper" in line and "unreadable answer" in line for line in self.log), self.log)

    def test_a_scholarly_search_without_hits_pays_for_one_query_call(self):
        with mock.patch.object(L, "call_llm_with_text_prompt", return_value={"parsed_response": None}) as llm, \
                mock.patch.object(L, "s2_keyword_search", return_value=[]):
            self.assertEqual(
                self.agent._process_search_task_google({"section": "S", "focus": "f", "context": "c"}, {}, "2025-01"), [])
        self.assertEqual(llm.call_count, 1)

    def test_prompts_and_files_carry_chinese_as_text(self):
        self.agent.context_files["idea.md"] = "旋转对称性误差 \ud83d"  # with a lone surrogate, which UTF-8 cannot carry
        with mock.patch.object(L, "call_llm_with_text_prompt", return_value={"parsed_response": "LATEX"}) as llm:
            self.agent._synthesize_content({}, [], "2025-01")
        prompt = llm.call_args.kwargs["prompt"]
        self.assertIn("旋转对称性误差 ?", prompt)
        self.assertNotIn("\\u", prompt)
        # These two are pasted into later prompts as they are.
        outline_path = os.path.join(self.out, "outline_v1.json")
        self.agent._save_outputs("tex", "bib", {"k": {"title": "综述"}}, {"title": "大纲"}, outline_path)
        for path, text in ((os.path.join(self.out, "citation_map.json"), "综述"), (outline_path, "大纲")):
            with open(path, encoding="utf-8") as f:
                raw = f.read()
            self.assertIn(text, raw)
            json.loads(raw)


class MultiKeywordSearchTests(unittest.TestCase):
    def search(self, results, **kwargs):
        asked = []

        def source(name):
            return lambda query, limit: asked.append(name) or [dict(r) for r in results.get(name, [])]

        with mock.patch.dict(S.SOURCES, {name: source(name) for name in S.SOURCES}):
            hits = S.multi_keyword_search("q", limit=2, sources=["openalex", "crossref", "dblp"], **kwargs)
        return asked, hits

    def test_stops_when_no_source_could_add_anything(self):
        full = [record("One"), record("Two")]
        asked, hits = self.search({"openalex": full})
        self.assertEqual(asked, ["openalex"])
        self.assertEqual([h["title"] for h in hits], ["One", "Two"])

    def test_goes_on_for_missing_abstracts_unless_they_are_not_needed(self):
        bare = [record("One", abstract=""), record("Two")]
        asked, hits = self.search({"openalex": bare, "crossref": [record("One", abstract="Found later.")]})
        self.assertEqual(asked, ["openalex", "crossref"])
        self.assertEqual(hits[0]["abstract"], "Found later.")
        asked, _ = self.search({"openalex": bare}, require_abstract=False)
        self.assertEqual(asked, ["openalex"])


if __name__ == "__main__":
    unittest.main()
