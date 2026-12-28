"""A historical preview is not permission to revise the current, different figure."""

import argparse
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import figure_studio as studio


class FigureVersionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.bundle = self.base / "chart"
        self.bundle.mkdir()
        self.manifest = self.bundle / "manifest.json"
        versions = [{"version": v, "image_rel": v + ".png"} for v in ["v1", "v2"]]
        for v in versions:
            (self.bundle / v["image_rel"]).write_bytes(v["version"].encode())
        self.manifest.write_text(json.dumps(dict(active_version="v2", versions=versions,
                                                 target_rel_path="current.png")), encoding="utf-8")
        self.args = argparse.Namespace(bundle=str(self.bundle), base_dir=str(self.base),
                                       version="v1", expected_active="v2", instruction="move title", bbox="")

    def test_preview_version_is_checked_before_restore_or_model_use(self):
        self.args.expected_active = "v1"
        original = self.manifest.read_bytes()
        for operation in (studio.cmd_restore, studio.cmd_revise):
            with self.assertRaisesRegex(studio.StudioError, "版本已变化"):
                operation(self.args)
        self.assertEqual(self.manifest.read_bytes(), original)
        self.assertFalse((self.base / "current.png").exists())

    def test_lock_excludes_second_writer_and_releases_on_failure(self):
        with self.assertRaisesRegex(RuntimeError, "interrupted"):
            with studio._edit_bundle(self.args):
                with self.assertRaisesRegex(studio.StudioError, "正在修改"):
                    studio.cmd_restore(self.args)
                raise RuntimeError("interrupted")
        result = studio.cmd_restore(self.args)
        self.assertTrue(result["bundle"]["supportsVersionCheck"])
        self.assertEqual(result["bundle"]["activeVersion"], "v1")
        self.assertEqual((self.base / "current.png").read_bytes(), b"v1")
        del self.args.expected_active  # a client that predates the version check
        self.args.version = "v2"
        self.assertEqual(studio.cmd_restore(self.args)["bundle"]["activeVersion"], "v2")

    def test_interrupted_write_preserves_the_last_good_image(self):
        target = self.base / "current.png"
        target.write_bytes(b"complete")

        def fail(src, dst):
            Path(dst).write_bytes(b"partial")
            raise OSError("disk full")

        with patch.object(studio.shutil, "copy2", side_effect=fail), self.assertRaises(OSError):
            studio.cmd_restore(self.args)
        self.assertEqual(target.read_bytes(), b"complete")
        self.assertEqual(json.loads(self.manifest.read_text(encoding="utf-8"))["active_version"], "v2")
        self.assertEqual(sorted(p.name for p in self.base.iterdir()), ["chart", "current.png"])

    def test_locked_manifest_rolls_back_all_published_copies(self):
        target = self.base / "current.png"
        target.write_bytes(b"v2")
        copies = self.base / "latex_writeup" / "figures"
        copies.mkdir(parents=True)
        original = os.replace

        def locked(source, destination):
            if Path(destination) == self.manifest:
                raise PermissionError("busy")
            original(source, destination)

        with patch.object(studio.os, "replace", locked), self.assertRaises(PermissionError):
            studio.cmd_restore(self.args)
        self.assertEqual(target.read_bytes(), b"v2")
        self.assertEqual(list(copies.iterdir()), [])
        self.assertEqual(json.loads(self.manifest.read_text(encoding="utf-8"))["active_version"], "v2")

    def test_restoring_svg_uses_its_vector_source_instead_of_the_png_preview(self):
        manifest = json.loads(self.manifest.read_text(encoding="utf-8"))
        manifest["versions"][0]["svg_rel"] = "v1.svg"
        (self.bundle / "v1.svg").write_bytes(b"<svg/>")
        for target in ("current.svg", "current.png"):
            manifest["target_rel_path"] = target
            manifest["target_svg_rel_path"] = "current.svg"
            self.manifest.write_text(json.dumps(manifest), encoding="utf-8")
            result = studio.cmd_restore(self.args)
            self.assertEqual((self.base / "current.svg").read_bytes(), b"<svg/>")
            self.assertEqual(len(result["synced"]), 1 if target.endswith(".svg") else 2)
        self.assertEqual((self.base / "current.png").read_bytes(), b"v1")
