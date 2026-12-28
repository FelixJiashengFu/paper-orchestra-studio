"""Offline, restart-safe accounting for both paper writers."""

import json
import os
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock

os.environ.setdefault("PO_PRICING_ONLINE", "0")
from utils import usage_tracker as usage
from utils.report_io import atomic_write_text
from utils.run_reports import with_run_reports


class ResumeUsageTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(usage.reset)
        self.addCleanup(usage.end_run)
        self.run = Path(folder.name)
        self.path = self.run / "usage_report.json"

    def read(self):
        return json.loads(self.path.read_text(encoding="utf-8"))

    def test_resume_adds_only_new_requests_and_keeps_the_live_file(self):
        @with_run_reports
        def writer(base_dir, resume=False):
            if not resume:
                usage.record("qwen", "qwen-max", 420, 70, details={"cache_read_tokens": 20})
            else:
                self.assertEqual(self.read()["totals"]["input_tokens"], 420)
                usage.record_error("qwen", "qwen-max")
                self.assertEqual(self.read()["totals"]["errors"], 1)
                usage.record("other", "local", 25, 4)
                raise RuntimeError("stopped")

        writer(self.run)
        first = self.read()
        self.assertNotIn("resume", first)
        with self.assertRaisesRegex(RuntimeError, "stopped"):
            writer(self.run, True)  # positional resume
        second = self.read()
        self.assertEqual(second["totals"], {"calls": 3, "errors": 1, "input_tokens": 445, "output_tokens": 74})
        self.assertEqual(second["resume"]["previous_totals"], first["totals"])
        self.assertEqual(second["resume"]["current_totals"],
                         {"calls": 2, "errors": 1, "input_tokens": 25, "output_tokens": 4})
        self.assertFalse(second["resume"]["history_incomplete"])
        self.assertEqual(second["by_model"][1]["cache_read_tokens"], 20)
        self.assertEqual(second["by_model"][1]["cost"], first["by_model"][0]["cost"])

        @with_run_reports
        def no_calls(base_dir, resume=False):
            return False

        for _ in range(2):
            no_calls(self.run, resume=True)
            latest = self.read()
            self.assertEqual(latest["totals"], second["totals"])
            self.assertEqual(latest["by_model"], second["by_model"])
            self.assertEqual(latest["resume"]["current_totals"]["calls"], 0)
        no_calls(self.run)
        self.assertNotIn("resume", self.read())
        self.assertEqual(self.read()["totals"]["calls"], 0)

    def test_overlapping_papers_keep_threaded_work_and_resumed_totals_separate(self):
        barrier = threading.Barrier(2, timeout=15)
        folders = [self.run / name for name in ("writer", "reviewer")]
        for folder in folders:
            folder.mkdir()
        usage.begin_run(folders[0])
        usage.record("p", "first-attempt", 23, 3)
        usage.end_run(folders[0])

        @with_run_reports
        def writer(base_dir, resume=False):
            model = base_dir.name
            barrier.wait()
            usage.record("p", model, 7, 1)
            with usage.RunThreadPool(max_workers=2) as pool:
                list(pool.map(lambda _: usage.record("p", model, 2, 1), range(4)))
            barrier.wait()
            return False

        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(writer, d, resume=(i == 0)) for i, d in enumerate(folders)]
            for job in jobs:
                job.result()

        for i, folder in enumerate(folders):
            result = json.loads((folder / "usage_report.json").read_text(encoding="utf-8"))
            self.assertEqual(result["totals"]["calls"], 6 if i == 0 else 5)
            self.assertEqual(result["totals"]["input_tokens"], 38 if i == 0 else 15)
            self.assertNotIn(folders[1 - i].name, [r["model"] for r in result["by_model"]])
            if i == 0:
                self.assertEqual(result["resume"]["current_totals"]["calls"], 5)

    def test_unbound_writer_never_ends_another_session(self):
        @with_run_reports
        def no_directory(base_dir=None):
            usage.record("p", "unrelated", 3, 1)

        usage.begin_run(self.run)
        usage.record("p", "our-paper", 1, 2)
        no_directory()
        usage.record("p", "our-paper", 2, 2)
        usage.end_run(self.run)
        self.assertEqual(self.read()["totals"]["input_tokens"], 3)
        self.assertEqual([r["model"] for r in self.read()["by_model"]], ["our-paper"])

    def test_restores_from_disk_preserving_original_price_and_detail_counters(self):
        counts = dict(calls=1, errors=0, input_tokens=200, output_tokens=45)
        row = dict(provider="qwen", model="qwen-max", **counts, cache_write_tokens=60,
                   cache_write_1h_tokens=45, search_queries=2, images=1,
                   cost=dict(amount=3.25, currency="CNY", source="official", price_as_of="2025-02-01"))
        self.path.write_text(json.dumps(dict(totals=counts, by_model=[row])), encoding="utf-8")
        usage.begin_run(self.run, resume=True)
        usage.record("qwen", "qwen-max", 4000, 1000, details={"cache_write_tokens": 5})
        usage.end_run(self.run)
        added = usage.report()["by_model"][0]["cost"]["amount"]
        model, = self.read()["by_model"]
        self.assertAlmostEqual(model["cost"]["amount"], 3.25 + added, places=6)
        self.assertEqual(model["input_tokens"], 4200)
        self.assertEqual(model["cache_write_tokens"], 65)
        self.assertEqual(model["cache_write_1h_tokens"], 45)
        self.assertEqual(model["search_queries"], 2)
        self.assertEqual(model["images"], 1)

    def test_legacy_unpriced_tokens_are_not_dropped_when_more_calls_are_priced(self):
        counts = dict(calls=1, errors=0, input_tokens=10000, output_tokens=200)
        row = dict(provider="qwen", model="qwen-max", **counts)
        self.path.write_text(json.dumps(dict(totals=counts, by_model=[row])), encoding="utf-8")
        usage.begin_run(self.run, resume=True)
        usage.record("qwen", "qwen-max", 10000, 200)
        usage.end_run(self.run)
        one_call = usage.report()["by_model"][0]["cost"]["amount"]
        self.assertAlmostEqual(self.read()["by_model"][0]["cost"]["amount"], 2 * one_call, places=5)

    def test_missing_history_is_marked_even_after_another_resume(self):
        usage.begin_run(self.run, resume=True)
        usage.record("p", "m", 2, 1)
        usage.end_run(self.run)
        usage.begin_run(self.run, resume=True)
        usage.end_run(self.run)
        self.assertTrue(self.read()["resume"]["history_incomplete"])
        self.assertEqual(self.read()["totals"]["input_tokens"], 2)

    def test_invalid_history_is_preserved_without_inventing_usage(self):
        counts = dict(calls=1, errors=0, input_tokens=200, output_tokens=45)
        row = dict(provider="p", model="m", **counts)
        for malformed in [b'{"totals":', b'null', b'\xff',
                          json.dumps(dict(totals=counts, by_model=[row, row])).encode(),
                          json.dumps(dict(totals=counts, by_model=[dict(row, calls=-1)])).encode(),
                          json.dumps(dict(totals=counts, by_model=[])).encode()]:
            with self.subTest(malformed=malformed):
                self.path.write_bytes(malformed)
                usage.begin_run(self.run, resume=True)
                usage.record("x", "y", 4, 2)
                usage.end_run(self.run)
                self.assertEqual(self.read()["totals"]["calls"], 1)
                self.assertTrue(self.read()["resume"]["history_incomplete"])
                self.assertIn(malformed, [p.read_bytes() for p in self.run.glob("usage_report.invalid-*.json")])

    def test_unreadable_history_is_not_overwritten(self):
        self.path.write_text("preserve me", encoding="utf-8")
        with mock.patch("utils.usage_tracker.open", side_effect=PermissionError("locked")):
            usage.begin_run(self.run, resume=True)
            usage.record("p", "m", 2, 1)
            self.assertIsNone(usage.end_run(self.run))
        self.assertEqual(self.path.read_text(encoding="utf-8"), "preserve me")
        self.assertEqual(usage.report(self.run)["totals"]["calls"], 1)

    def test_full_disk_does_not_truncate_the_last_good_checkpoint(self):
        self.path.write_text("valid", encoding="utf-8")
        real_open = open

        def no_space(path, *args, **kwargs):
            if str(path).endswith(".tmp"):
                raise OSError(28, "No space left on device")
            return real_open(path, *args, **kwargs)

        with mock.patch("utils.report_io.open", no_space), self.assertRaises(OSError):
            atomic_write_text(str(self.path), "new version")
        self.assertEqual(self.path.read_text(encoding="utf-8"), "valid")
