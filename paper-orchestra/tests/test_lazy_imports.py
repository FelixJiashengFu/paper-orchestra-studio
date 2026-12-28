"""The pipeline loads a provider's SDK when it first talks to that provider.

All three SDKs, OpenCV and two PDF libraries used to be imported by every
command (seconds and ~300 MB, also for a run that uses one provider or fails
its credential check), and a missing one stopped runs that did not need it.
"""

import os
import subprocess
import sys
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CHECK = """
import sys
sys.path.insert(0, sys.argv[1])
for name in sys.argv[3].split(","):
    sys.modules[name] = None  # as if not installed
__import__(sys.argv[2])
"""


class LazyImportTests(unittest.TestCase):
    def check(self, module, *absent):
        done = subprocess.run([sys.executable, "-c", CHECK, REPO_ROOT, module, ",".join(absent)],
                              capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
        self.assertEqual(done.returncode, 0, done.stderr[-1500:])

    def test_the_dispatcher_needs_no_sdk(self):
        self.check("utils.llm_backend_utils", "openai", "anthropic", "google.genai", "cv2", "pymupdf")

    def test_the_pipeline_needs_no_sdk(self):
        self.check("methods.paper_writer_with_plotting", "openai", "anthropic", "google.genai",
                   "pymupdf4llm", "matplotlib")

    def test_loading_plot_prompts_does_not_scan_system_fonts(self):
        # New macOS systems can spend minutes in SPFontsDataType, even fail
        # to enumerate fonts. Only the isolated drawing worker needs pyplot.
        self.check("utils.paper_banana_utils", "matplotlib")


if __name__ == "__main__":
    unittest.main()
