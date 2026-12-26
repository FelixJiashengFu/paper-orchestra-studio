"""SectionWritingAgent: which figures it offers the model, and which drafts it accepts.

- "photo.jpeg" and "Fig1.PNG" became "photo.jpeg.png" and "Fig1.PNG.png": files
  that do not exist, so the user's figure was missing from the paper;
- without figures/info.json (the command line never asks for one) the model was
  told that there are no figures;
- a draft cut off by the model's output limit was saved as finished;
- an unreadable input file ended the stage as if it had worked.
"""

import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import methods.agents.section_writing_agent as W  # noqa: E402

DRAFT = "\\documentclass{article}\\begin{document}Text\\end{document}"


class SectionWritingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.figures = os.path.join(self.dir, "figures")
        os.mkdir(self.figures)
        for name in ("outline.json", "template.tex", "idea.md", "log.md", "cites.json", "guide.md"):
            self.write(name, "{}")
        for name in ("Fig1.PNG", "photo.jpeg", "chart.pdf", "scan.Jpg", "notes.txt"):
            self.write(os.path.join("figures", name), "x")

    def write(self, name, text, encoding="utf-8"):
        with open(os.path.join(self.dir, name), "w", encoding=encoding) as f:
            f.write(text)

    def run_agent(self, draft=DRAFT):
        path = lambda name: os.path.join(self.dir, name)  # noqa: E731
        agent = W.SectionWritingAgent(
            outline_path=path("outline.json"), template_path=path("template.tex"), idea_path=path("idea.md"),
            experimental_log_path=path("log.md"), citation_map_path=path("cites.json"),
            figures_info_path=os.path.join(self.figures, "info.json"), guidelines_path=path("guide.md"))
        with mock.patch.object(W, "call_llm_with_images", return_value={"parsed_response": draft}) as llm, \
                mock.patch.object(W, "resolve_task_model", lambda model, task: "fake:model"), \
                mock.patch("builtins.print"):
            agent.run(output_path=path("draft.tex"))
        sent = llm.call_args.kwargs
        return sent["prompt"], [os.path.basename(p) for p in sent["images"]]

    def test_figure_names_keep_their_own_extension(self):
        info = [{"name": n, "caption": "c"} for n in ("Fig1.PNG", "photo.jpeg", "chart.pdf", "scan.Jpg", "plain")]
        self.write(os.path.join("figures", "info.json"), json.dumps(info))
        prompt, images = self.run_agent()
        for name in ("Fig1.PNG", "photo.jpeg", "chart.pdf", "scan.Jpg", "plain.png"):
            self.assertIn(f"Filename: {name}\n", prompt)
        self.assertEqual(images, ["Fig1.PNG", "photo.jpeg", "scan.Jpg"])

    def test_figures_without_an_info_file_are_offered(self):
        prompt, images = self.run_agent()
        self.assertNotIn("No figures provided.", prompt)
        self.assertEqual(prompt.count("  - Filename: "), 4)
        self.assertEqual(images, ["Fig1.PNG", "photo.jpeg", "scan.Jpg"])

    def test_an_empty_info_file_still_means_no_figures(self):
        self.write(os.path.join("figures", "info.json"), "[]")
        self.assertIn("No figures provided.", self.run_agent()[0])

    def test_a_cut_off_draft_is_refused(self):
        with self.assertRaisesRegex(ValueError, "incomplete"):
            self.run_agent(draft=DRAFT.replace("\\end{document}", ""))
        self.assertFalse(os.path.exists(os.path.join(self.dir, "draft.tex")))

    def test_an_unreadable_input_is_an_error(self):
        self.write("log.md", "实验数据", encoding="gbk")
        with self.assertRaises(UnicodeDecodeError):
            self.run_agent()


if __name__ == "__main__":
    unittest.main()
