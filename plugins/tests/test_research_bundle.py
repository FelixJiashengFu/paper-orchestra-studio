"""Local round trips plus optional independent validation with bagit-python."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import stat
import tempfile
import unittest
from unittest import mock
import warnings
import zipfile

MODULE = Path(__file__).resolve().parents[1] / "shared" / "mcp_server" / "po_research_bundle.py"
spec = importlib.util.spec_from_file_location("bundle_test_module", MODULE)
bundle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bundle)


class ResearchBundleTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.run_dir = self.root / "run"
        self.path = self.root / "research.zip"
        self.files = {"main.tex": b"Source", "图表/实验 1.csv": b"x,y\n1,2\n", "empty.txt": b""}
        for name, content in self.files.items():
            path = self.run_dir / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        (self.run_dir / ".env").write_text("Do not include", encoding="utf-8")
        (self.run_dir / "unselected.txt").write_text("Private notes", encoding="utf-8")

    def call(self, action, **kwargs):
        args = {"action": action}
        if action != "verify":
            args.update(run_dir=str(self.run_dir), files=list(self.files))
        if action != "preview":
            args["bundle_path"] = str(self.path)
        return bundle.run(dict(args, **kwargs))

    def rewrite(self, edit):
        with zipfile.ZipFile(self.path) as archive:
            entries = {name: archive.read(name) for name in archive.namelist()}
        with zipfile.ZipFile(self.path, "w") as archive:
            edit(entries, archive)
            for name, data in entries.items():
                archive.writestr(name, data)

    def test_explicit_selection_no_upload_or_source_paths(self):
        preview = self.call("preview")
        self.assertEqual(preview["fileCount"], 3)
        self.assertEqual(preview["payloadBytes"], sum(map(len, self.files.values())))
        self.assertFalse(self.path.exists())
        pin = preview["manifestSha256"]
        made = self.call("create", expected_manifest_sha256=pin)
        self.assertTrue(made["valid"])
        self.assertEqual(self.call("verify", expected_manifest_sha256=pin)["files"], preview["files"])
        self.assertNotIn(str(self.root), json.dumps(made))
        self.assertIn("Review file contents", made["warning"])
        with zipfile.ZipFile(self.path) as archive:
            self.assertEqual(set(archive.namelist()), {"data/" + n for n in self.files} | bundle._TAGS)
            manifest = archive.read("manifest-sha256.txt")
            self.assertEqual(hashlib.sha256(manifest).hexdigest(), pin)
            for name, content in self.files.items():
                self.assertEqual(content, archive.read("data/" + name))
                self.assertIn(f"{hashlib.sha256(content).hexdigest()}  data/{name}\n", manifest.decode())
        other = self.root / "other.zip"
        self.call("create", files=list(reversed(self.files)), bundle_path=str(other))
        self.assertEqual(self.path.read_bytes(), other.read_bytes())

    def test_mutation_after_preview_and_no_overwrite(self):
        pin = self.call("preview")["manifestSha256"]
        (self.run_dir / "main.tex").write_bytes(b"Edited")
        with self.assertRaisesRegex(ValueError, "Preview again"):
            self.call("create", expected_manifest_sha256=pin)
        self.assertFalse(self.path.exists())
        self.call("create")
        self.assertFalse(self.call("verify", expected_manifest_sha256=pin)["valid"])
        previous = self.path.read_bytes()
        with self.assertRaises(FileExistsError):
            self.call("create")
        self.assertEqual(previous, self.path.read_bytes())

    def test_file_selection_rejects_unsafe_or_sensitive_names(self):
        for names in ([], ["../outside"], ["/abs"], ["C:/absolute"], ["dir\\file"], ["dir//file"],
                      [".env"], ["credentials.json"], ["providers.json"], ["x/id_ed25519"],
                      ["config/token.txt"], ["db.sqlite-wal"], ["file.pem"], [".ssh/key"],
                      ["file.txt:stream"], ["con.txt"], ["data/aux"], ["a\nb"], ["truncated\x00x"],
                      ["a%0d"], ["./name"], ["a", "a/b"], ["A", "a"], ["a", "a"],
                      ["paper*.tex"], ["a"] * (bundle._MAX_FILES + 1)):
            with self.subTest(names=names), self.assertRaises(ValueError):
                self.call("create", files=names)
        credentials = self.root / ".ssh"
        credentials.mkdir()
        (credentials / "config").write_bytes(b"Private")
        with self.assertRaises(ValueError):
            self.call("preview", run_dir=str(credentials), files=["config"])
        with self.assertRaises(ValueError):
            self.call("create", expected_manifest_sha256="")
        with self.assertRaises(ValueError):
            self.call("create", files=["图表"])
        with self.assertRaises(FileNotFoundError):
            self.call("create", files=["missing.tex"])
        self.assertFalse(self.path.exists())

    def test_no_symlinks_or_hard_links(self):
        try:
            (self.run_dir / "linked.txt").symlink_to("main.tex")
            (self.run_dir / "linked").symlink_to(self.run_dir / "图表", target_is_directory=True)
            os.link(self.run_dir / "main.tex", self.run_dir / "duplicate.tex")
        except OSError as exc:
            self.skipTest(str(exc))
        for name in ("linked.txt", "linked/实验 1.csv", "duplicate.tex"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.call("create", files=[name])
        self.assertFalse(self.path.exists())

    def test_detects_corruption_even_if_zip_crc_is_rebuilt(self):
        for name in ["data/main.tex", *sorted(bundle._TAGS)]:
            with self.subTest(name=name):
                self.call("create")
                self.rewrite(lambda rows, _: rows.update({name: b"edited"}))
                self.assertFalse(self.call("verify")["valid"])
                self.path.unlink()

    def test_rejects_missing_extra_duplicate_and_unsafe_members_without_extracting(self):
        def link(rows, archive):
            entry = zipfile.ZipInfo("data/link")
            entry.external_attr = (stat.S_IFLNK | 0o777) << 16
            archive.writestr(entry, "../outside")

        for edit in (lambda rows, _: rows.pop("data/main.tex"),
                     lambda rows, _: rows.pop("manifest-sha512.txt"),
                     lambda rows, _: rows.update({"data/extra.csv": b"content"}),
                     lambda rows, _: rows.update({"data/../outside": b"content"}),
                     lambda rows, _: rows.update({"fetch.txt": b"https://example.org/"}),
                     lambda rows, archive: archive.writestr("data/main.tex", b"duplicate"),
                     link):
            self.call("create")
            with warnings.catch_warnings():
                warnings.filterwarnings("ignore", message="Duplicate name")
                self.rewrite(edit)
            self.assertFalse(self.call("verify")["valid"])
            self.path.unlink()
        self.assertFalse((self.root / "outside").exists())
        self.assertFalse((self.root / "data").exists())

    def test_size_limits_and_invalid_zip(self):
        for key in ("_MAX_FILE", "_MAX_TOTAL"):
            with mock.patch.object(bundle, key, 1), self.assertRaises(ValueError):
                self.call("create")
        self.call("create")
        for key in ("_MAX_ARCHIVE", "_MAX_FILE", "_MAX_TOTAL", "_MAX_FILES"):
            with mock.patch.object(bundle, key, 1):
                self.assertFalse(self.call("verify")["valid"])
        self.path.write_bytes(b"not a zip")
        self.assertFalse(self.call("verify")["ok"])

    @unittest.skipUnless(importlib.util.find_spec("bagit"), "Optional external BagIt validator")
    def test_rfc_interoperability(self):
        import bagit

        self.call("create")
        check = self.root / "check"
        # Copy only the fixture names we control. The runtime verifier never extracts.
        with zipfile.ZipFile(self.path) as archive:
            for name in bundle._TAGS | {"data/" + n for n in self.files}:
                path = check / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(archive.read(name))
        self.assertTrue(bagit.Bag(str(check)).validate())
