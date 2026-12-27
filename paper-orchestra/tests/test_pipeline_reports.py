"""The real write_single_paper (both variants) with stand-in agents: the new reports appear
next to the unchanged outputs on a successful run.

The literature agent is the real one (search, LLM and metadata lookups are patched), so its
references.bib / references_meta.json flow through the pipeline to the citation audit.
"""

import json
import os
import shutil
import sys
import tempfile
import unittest
from unittest import mock

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import methods.agents.literature_review_agent as L  # noqa: E402
os.environ.setdefault("PO_PRICING_ONLINE", "0")  # no price-list downloads in tests
from utils import usage_tracker as U  # noqa: E402

RECORDS = {
    "Attention Is All You Need": {
        "title": "Attention Is All You Need", "authors": [{"name": "Ashish Vaswani"}], "year": 2017,
        "venue": "NeurIPS", "abstract": "Transformers.", "doi": "10.48550/arXiv.1706.03762",
        "url": "https://www.semanticscholar.org/paper/abc", "source": "semantic_scholar",
    },
    "Some Workshop Paper": {
        "title": "Some Workshop Paper", "authors": [{"name": "Jane Smith"}], "year": 2020, "venue": "WS",
        "abstract": "Text.", "source": "dblp",
    },
}
OUTLINE = {"intro_related_work_plan": {"introduction_strategy": {"search_directions": ["attention"]},
                                       "related_work_strategy": {"subsections": []}},
           "section_plan": []}


class FakeOutlineAgent:
    def __init__(self, model_name, cutoff_date):
        pass

    def run(self, idea_file, experimental_log_file, latex_template_file, conference_guidelines_file,
            output_filepath):
        U.record("fake", "outline-model", 10, 5)
        with open(output_filepath, "w") as f:
            json.dump(OUTLINE, f)


class FakePlottingAgent:
    def __init__(self, **kw):
        pass

    def run(self, outline_json_path, raw_materials_dir, output_filepath):
        with open(output_filepath, "w", encoding="utf-8") as f:
            json.dump([], f)
        return []


class FakeSectionWritingAgent:
    def __init__(self, **kw):
        pass

    def run(self, output_path):
        with open(output_path, "w") as f:
            f.write(r"\begin{document}draft\end{document}")


class FakeContentRefinementAgent:
    def __init__(self, work_dir, **kw):
        self.work_dir = work_dir

    def run(self, texfile_path):
        U.record("fake", "refine-model", 100, 50)
        with open(os.path.join(self.work_dir, "final_refined_paper.tex"), "w") as f:
            f.write("\\begin{document}\\citep{Vaswani2017AttentionAll,Smith2020SomeWorkshop}"
                    "\\cite{Ghost2024Missing}\\bibliography{references}\\end{document}")
        pdf = os.path.join(self.work_dir, "final_refined_paper.pdf")
        with open(pdf, "wb") as f:
            f.write(b"%PDF-1.4 fake")
        return pdf


def fake_llm(prompt, model_name, **kw):
    U.record("fake", "lit-writer", 7, 3)
    if prompt.startswith("You are screening a reference library"):  # relevance screen (non-Gemini path)
        return {"raw_response": '{"irrelevant": []}', "parsed_response": {"irrelevant": []}}
    return {"raw_response": "LATEX", "parsed_response": "\\section{Introduction} \\cite{Vaswani2017AttentionAll}"}


class PipelineReportsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.run_dir = os.path.join(self.tmp.name, "run")
        materials = os.path.join(self.run_dir, "raw_materials")
        os.makedirs(os.path.join(materials, "figures"))
        for name in ("idea_sparse.md", "experimental_log.md"):
            with open(os.path.join(materials, name), "w") as f:
                f.write("# text")
        self.template = os.path.join(REPO_ROOT, "templates", "iclr2025")

    def tearDown(self):
        U.end_run()
        U.reset()
        self.tmp.cleanup()

    def run_writer(self, module, candidates=None, **kwargs):
        if candidates is None:
            candidates = [{"title": t, "year": r["year"], "reason": "why"} for t, r in RECORDS.items()]
        patches = [
            mock.patch.object(module, "OutlineAgent", FakeOutlineAgent),
            mock.patch.object(module, "SectionWritingAgent", FakeSectionWritingAgent),
            mock.patch.object(module, "ContentRefinementAgent", FakeContentRefinementAgent),
            mock.patch.object(L.HybridLiteratureAgent, "_discover_candidates", return_value=candidates),
            mock.patch.object(L, "enrich_lookup", side_effect=lambda t, *a, **k: dict(RECORDS[t])),
            mock.patch.object(L, "call_llm_with_text_prompt", side_effect=fake_llm),
            mock.patch.object(L, "literature_search_backend", return_value=("", "")),
            mock.patch("builtins.print"),
        ]
        if hasattr(module, "PlottingAgent"):
            patches.append(mock.patch.object(module, "PlottingAgent", FakePlottingAgent))
        for p in patches:
            p.start()
        try:
            return module.write_single_paper(
                base_dir=self.run_dir, latex_template_dir=self.template, idea_filename="idea_sparse.md",
                experimental_log_filename="experimental_log.md", writer_model_name="fake:writer",
                reflection_model_name="fake:reflect", research_cutoff="2025-01", **kwargs,
            )
        finally:
            for p in reversed(patches):
                p.stop()

    def check_run(self, attempts=1):
        rd = self.run_dir
        # The original outputs, where they always were.
        for rel in ("final_paper.pdf", "outline.json", "latex_writeup/references.bib",
                    "literature_agent_output/references.bib", "literature_agent_output/citation_map.json",
                    "content_refinement_workdir/final_refined_paper.tex"):
            self.assertTrue(os.path.isfile(os.path.join(rd, rel)), rel)
        with open(os.path.join(rd, "latex_writeup", "references.bib"), encoding="utf-8") as f:
            self.assertNotIn("doi", f.read().lower())

        with open(os.path.join(rd, "usage_report.json"), encoding="utf-8") as f:
            usage = json.load(f)
        # outline + relevance screen + literature write-up + refinement
        per_attempt = {"calls": 4, "errors": 0, "input_tokens": 124, "output_tokens": 61}
        self.assertEqual(usage["totals"], {k: v * attempts for k, v in per_attempt.items()})
        if attempts > 1:
            self.assertEqual(usage["resume"]["current_totals"], per_attempt)

        with open(os.path.join(rd, "literature_agent_output", "references_meta.json"), encoding="utf-8") as f:
            meta = json.load(f)
        self.assertEqual(sorted(meta), ["Smith2020SomeWorkshop", "Vaswani2017AttentionAll"])

        with open(os.path.join(rd, "citation_audit.json"), encoding="utf-8") as f:
            audit = json.load(f)
        self.assertEqual(audit["tex_file"], "content_refinement_workdir/final_refined_paper.tex")
        self.assertEqual(audit["bib_file"], "content_refinement_workdir/references.bib")
        self.assertEqual(audit["missing_in_bib"], ["Ghost2024Missing"])
        status = {e["key"]: e["status"] for e in audit["entries"]}
        self.assertEqual(status, {"Vaswani2017AttentionAll": "verified", "Smith2020SomeWorkshop": "metadata_only"})
        self.assertTrue(os.path.isfile(os.path.join(rd, "citation_audit.md")))

    def test_paper_writer(self):
        from methods import paper_writer

        self.assertIs(self.run_writer(paper_writer), True)
        self.check_run()

    def test_paper_writer_with_plotting(self):
        from methods import paper_writer_with_plotting

        self.assertIs(self.run_writer(paper_writer_with_plotting), True)
        self.check_run()
        self.assertTrue(os.path.isfile(os.path.join(self.run_dir, "time_breakdown.json")))

    def test_rerun_failure_removes_old_audit(self):
        from methods import paper_writer

        self.assertIs(self.run_writer(paper_writer), True)
        shutil.rmtree(os.path.join(self.run_dir, "raw_materials"))  # the next run fails early
        with mock.patch("builtins.print"):
            self.assertIs(paper_writer.write_single_paper(base_dir=self.run_dir,
                                                          latex_template_dir=self.template), False)
        self.assertFalse(os.path.exists(os.path.join(self.run_dir, "citation_audit.json")))
        with open(os.path.join(self.run_dir, "usage_report.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["totals"]["calls"], 0)

    def test_resume_republishes_existing_refined_pdf(self):
        from methods import paper_writer, paper_writer_with_plotting

        for module in (paper_writer, paper_writer_with_plotting):
            with self.subTest(module=module.__name__):
                self.assertTrue(self.run_writer(module))
                published = os.path.join(self.run_dir, "final_paper.pdf")
                os.remove(published)
                self.assertTrue(self.run_writer(module, resume=True))
                self.assertTrue(os.path.isfile(published))
                with open(os.path.join(self.run_dir, "usage_report.json"), encoding="utf-8") as f:
                    usage = json.load(f)
                self.assertEqual(usage["totals"]["calls"], 4)
                self.assertEqual(usage["resume"]["current_totals"]["calls"], 0)

    def test_resume_rebuilds_invalid_checkpoint_and_its_dependents(self):
        from methods import paper_writer

        self.assertTrue(self.run_writer(paper_writer))
        provenance = os.path.join(self.run_dir, "literature_agent_output", "outline_v1.json")
        with open(provenance, "w", encoding="utf-8") as f:
            f.write("{")
        with mock.patch.object(FakeSectionWritingAgent, "run", autospec=True,
                               side_effect=FakeSectionWritingAgent.run) as rewrite:
            self.assertTrue(self.run_writer(paper_writer, resume=True))
            rewrite.assert_called_once()
        with open(provenance, encoding="utf-8") as f:
            self.assertIn("section_plan", json.load(f))
        with open(os.path.join(self.run_dir, "usage_report.json"), encoding="utf-8") as f:
            usage = json.load(f)
        self.assertEqual(usage["totals"]["calls"], 7)
        self.assertEqual(usage["resume"]["current_totals"]["calls"], 3)

    def test_plot_retry_keeps_completed_literature_and_redacts_failure(self):
        from methods import paper_writer_with_plotting

        original_run = FakePlottingAgent.run
        attempts = []

        def flaky_plot(self, *args, **kwargs):
            attempts.append(1)
            if len(attempts) == 1:
                raise RuntimeError("Temporary provider failure: Authorization: Bearer secret-value")
            return original_run(self, *args, **kwargs)

        with mock.patch.object(FakePlottingAgent, "run", flaky_plot):
            self.assertTrue(self.run_writer(paper_writer_with_plotting))
        self.assertEqual(len(attempts), 2)
        self.check_run()  # outline, literature and refinement each ran once
        with open(os.path.join(self.run_dir, "pipeline_state.json"), encoding="utf-8") as f:
            state_text = f.read()
        self.assertNotIn("secret-value", state_text)
        self.assertEqual([issue["stage"] for issue in json.loads(state_text)["issues"]], ["plotting"])

    def read_state(self):
        with open(os.path.join(self.run_dir, "pipeline_state.json"), encoding="utf-8") as f:
            return json.load(f)

    def test_a_draft_that_does_not_compile_is_written_again(self):
        # The retries, and later --resume, used to refine the same broken draft
        # each time, so one bad draft lost the whole run.
        from methods import paper_writer, paper_writer_with_plotting

        write_draft, refine = FakeSectionWritingAgent.run, FakeContentRefinementAgent.run
        for module in (paper_writer, paper_writer_with_plotting):
            for resumed in (False, True):
                with self.subTest(module=module.__name__, resumed=resumed):
                    drafts = []
                    broken = 3 if resumed else 1  # drafts that do not compile, before the first that does

                    def write(agent, output_path):
                        drafts.append(1)
                        write_draft(agent, output_path)

                    def run_refinement(agent, texfile_path):
                        if len(drafts) <= broken:
                            return " >> Error: Initial PDF failed to compile. Cannot review."
                        return refine(agent, texfile_path)

                    with mock.patch.object(FakeSectionWritingAgent, "run", write), \
                            mock.patch.object(FakeContentRefinementAgent, "run", run_refinement), \
                            mock.patch("utils.pipeline_state.shutil.which", return_value="/usr/bin/pdflatex"):
                        self.assertIs(self.run_writer(module), not resumed)
                        if resumed:
                            self.assertIs(self.run_writer(module, resume=True), True)
                    self.assertEqual(len(drafts), broken + 1)
                    self.assertEqual({n["status"] for n in self.read_state()["nodes"]} - {"skipped"}, {"completed"})

    def test_without_latex_the_paid_draft_is_kept(self):
        from methods import paper_writer

        with mock.patch.object(FakeContentRefinementAgent, "run", return_value=" >> Error: failed to compile"), \
                mock.patch.object(FakeSectionWritingAgent, "run", autospec=True,
                                  side_effect=FakeSectionWritingAgent.run) as write, \
                mock.patch("utils.pipeline_state.shutil.which", return_value=None):
            self.assertIs(self.run_writer(paper_writer), False)
        write.assert_called_once()
        self.assertIn("LaTeX was not found", self.read_state()["issues"][-1]["message"])
        self.assertTrue(self.run_writer(paper_writer, resume=True))

    def test_a_locked_state_file_does_not_repeat_a_finished_stage(self):
        # Windows refuses os.replace while another process has the file open.
        from methods import paper_writer

        replace = os.replace

        def busy(src, dst):
            if str(dst).endswith("pipeline_state.json"):
                raise PermissionError(13, "Access is denied")
            return replace(src, dst)

        with mock.patch("os.replace", busy):
            self.assertIs(self.run_writer(paper_writer), True)
        self.check_run()  # every stage ran once
        self.assertEqual(self.read_state()["issues"], [])

    def test_missing_references_and_figures_are_noted_in_the_state(self):
        from methods import paper_writer_with_plotting

        plan = {**OUTLINE, "plotting_plan": [{"figure_id": "fig_1"}, {"figure_id": "fig_2"}]}
        with mock.patch.dict(OUTLINE, plan), mock.patch.object(
            FakePlottingAgent, "run", return_value=[{"figure_id": "fig_1", "image_path": "figures/fig_1.jpg"}]
        ):
            self.assertTrue(self.run_writer(paper_writer_with_plotting, candidates=[]))
        issues = {i["stage"]: i for i in self.read_state()["issues"]}
        self.assertEqual({i["severity"] for i in issues.values()}, {"warning"})
        self.assertIn("No papers were found", issues["literature"]["message"])
        self.assertIn("1 of 2 planned figures", issues["plotting"]["message"])

    def test_new_inputs_invalidate_old_checkpoints(self):
        from methods import paper_writer

        self.assertTrue(self.run_writer(paper_writer))
        with open(os.path.join(self.run_dir, "raw_materials", "idea_sparse.md"), "a", encoding="utf-8") as f:
            f.write("\nNew experiment.")
        self.assertTrue(self.run_writer(paper_writer, resume=True))
        self.check_run(attempts=2)

    def test_empty_bibliography_is_a_valid_checkpoint(self):
        from methods import paper_writer

        self.assertTrue(self.run_writer(paper_writer, candidates=[]))
        bibliography = os.path.join(self.run_dir, "literature_agent_output", "references.bib")
        self.assertEqual(os.path.getsize(bibliography), 0)
        report_path = os.path.join(self.run_dir, "usage_report.json")
        with open(report_path, encoding="utf-8") as f:
            previous = json.load(f)["totals"]
        self.assertTrue(self.run_writer(paper_writer, resume=True))
        with open(report_path, encoding="utf-8") as f:
            usage = json.load(f)
        self.assertEqual(usage["totals"], previous)
        self.assertEqual(usage["resume"]["current_totals"]["calls"], 0)


if __name__ == "__main__":
    unittest.main()
