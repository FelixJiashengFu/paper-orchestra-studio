# Copyright 2026 PaperOrchestra Studio Contributors
# SPDX-License-Identifier: Apache-2.0
"""Offline source cleanup. No arbitrary flags, project configs, TeX or shell execution."""

from __future__ import annotations

from collections import Counter
import difflib
import hashlib
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unicodedata

DESCRIPTION = (
    "Preview local BibTeX NFC repair, bibtex-tidy formatting, latexindent, or "
    "arxiv-latex-cleaner in isolation. No compilation or upload. Diffs may contain "
    "manuscript text. Set dry_run=false with a NEW out_path to export a copy."
)
SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["action", "source_path"],
    "properties": {
        "action": {"type": "string", "enum": ["bib_nfc", "bib_tidy", "latexindent", "arxiv_clean"]},
        "source_path": {"type": "string", "description": "Absolute .bib, .tex or arxiv_clean source directory path."},
        "out_path": {"type": "string", "description": "New absolute file or directory path. Parent must exist."},
        "dry_run": {"type": "boolean", "default": True},
        "expected_sha256": {"type": "string", "pattern": "^[a-f0-9]{64}$",
                            "description": "Pass sourceSha256 from a preview to reject changed inputs."},
    },
}

# Keep all tool inputs constant. Only standalone, explicit actions invoke executables.
# https://github.com/FlamingTempura/bibtex-tidy#usage
# https://latexindentpl.readthedocs.io/en/latest/sec-how-to-use.html
# https://github.com/google-research/arxiv-latex-cleaner#usage
_COMMANDS = {
    "bib_tidy": ("bibtex-tidy", "source.bib", "--no-modify", "--output", "result.bib", "--no-merge",
                 "--no-escape", "--no-remove-dupe-fields", "--duplicates=doi,key", "--sort=key"),
    "latexindent": ("latexindent", "-d", "-s", "-o=result.tex", "source.tex"),
    "arxiv_clean": ("arxiv_latex_cleaner", "source", "--keep_bib"),
}
_INSTALL = {
    "bib_tidy": "npm install -g bibtex-tidy (Node.js 22+)",
    "latexindent": "TeX Live latexindent with Perl dependencies (File::HomeDir, YAML::Tiny)",
    "arxiv_clean": "pip install arxiv-latex-cleaner",
}
_TEXT_LIMIT = 4 * 1024 * 1024
_TREE_LIMIT = 64 * 1024 * 1024
_DIFF_LIMIT = 6000
_ALLOWED = {
    ".tex", ".tikz", ".bib", ".bbl", ".bst", ".sty", ".cls", ".clo", ".def", ".cfg",
    ".bbx", ".cbx", ".lbx", ".fd", ".eps", ".pdf", ".jpg", ".jpeg", ".png", ".svg",
}


def _link(path: Path) -> bool:
    """Also reject Windows junctions and other reparse points under Python 3.11."""
    info = path.lstat()
    return stat.S_ISLNK(info.st_mode) or bool(getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def _path(value: str, *, output: bool = False) -> Path:
    if not isinstance(value, str) or not value or any(ord(c) < 32 for c in value):
        raise ValueError("An absolute local path is required.")
    p = Path(value)
    if not p.is_absolute() or ".." in p.parts or not p.name or p.drive.startswith("\\\\"):
        raise ValueError("Use an absolute local path without '..'.")
    if os.name == "nt" and any(":" in part or part.endswith((" ", ".")) for part in p.parts[1:]):
        raise ValueError("Unsupported Windows path.")
    # macOS uses these fixed OS aliases for local temporary directories.
    if sys.platform == "darwin" and p.parts[1] in ("tmp", "var"):
        p = Path("/private").joinpath(*p.parts[1:])
    for ancestor in reversed(p.parents):
        if _link(ancestor) or not ancestor.is_dir():
            raise ValueError("Use an existing parent directory without symbolic links.")
    if output:
        if os.path.lexists(p):
            raise FileExistsError("Choose a new out_path. Existing files and directories are never overwritten.")
    elif _link(p):
        raise ValueError("Symbolic links are not supported.")
    return p


def _read(path: Path, limit: int) -> bytes:
    if _link(path) or not path.is_file() or path.stat().st_size > limit:
        raise ValueError(f"Expected a regular file up to {limit} bytes: {path.name}")
    with path.open("rb") as file:
        data = file.read(limit + 1)
    if len(data) > limit:
        raise ValueError("File exceeds size limit.")
    return data


def _write(path: Path, data: bytes) -> None:
    with path.open("xb") as file:
        file.write(data)


def _exec(action: str, work: Path, source_dir: Path) -> list[str]:
    # No inherited interpreter startup hooks or API keys. Don't run a project-local binary.
    def external_dirs(paths: list[str]) -> str:
        return os.pathsep.join(s for s in paths if Path(s).is_absolute()
                               and not Path(s).resolve().is_relative_to(source_dir))

    search = os.get_exec_path()
    if os.name != "nt":
        search += ["/opt/homebrew/bin", "/usr/local/bin", "/Library/TeX/texbin", str(Path.home() / ".local/bin")]
    env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR", "LANG", "LC_ALL") if k in os.environ}
    env.update(PATH=external_dirs(search), HOME=str(work), USERPROFILE=str(work), TMPDIR=str(work),
               TMP=str(work), TEMP=str(work), PYTHONUTF8="1", PYTHONSAFEPATH="1")
    if action == "latexindent" and os.getenv("PERL5LIB"):
        env["PERL5LIB"] = external_dirs(os.environ["PERL5LIB"].split(os.pathsep))
    name, *flags = _COMMANDS[action]
    exe = shutil.which(name, path=env["PATH"])
    if not exe or not Path(exe).is_absolute() or Path(exe).resolve().is_relative_to(source_dir):
        raise RuntimeError(f"{name} unavailable outside the source folder. Install {_INSTALL[action]}.")
    # https://docs.python.org/3.11/library/subprocess.html#subprocess.run
    with tempfile.TemporaryFile(dir=work) as log:
        try:
            proc = subprocess.run([exe, *flags], cwd=work, env=env, stdin=subprocess.DEVNULL,
                                  stdout=log, stderr=subprocess.STDOUT, timeout=45)
        except subprocess.TimeoutExpired as e:
            raise RuntimeError(f"{name} timed out after 45s.") from e
        log.seek(0)
        report = log.read(8192).decode("utf-8", "replace")
    if proc.returncode:
        raise RuntimeError(f"{name} exited {proc.returncode}. Check {_INSTALL[action]} and input. {report[:400]}")
    return [line[:240] for line in report.splitlines() if "DUPLICATE_ENTRY" in line][:10]


def _diff(before: str, after: str, name: str, room: int = _DIFF_LIMIT) -> tuple[str, bool]:
    """Bound both the sequence matching workload and the returned preview."""
    if before == after:
        return "", False
    # Skip identical prefix lines, including for changes near the end of large bibliographies.
    a, b = before.splitlines(True), after.splitlines(True)
    start = 0
    while start < min(len(a), len(b)) and a[start] == b[start]:
        start += 1
    start = max(start - 2, 0)
    stop = start + 1000
    label = f"{name} (from line {start + 1})"
    lines = difflib.unified_diff(a[start:stop], b[start:stop], f"a/{label}", f"b/{label}", n=2)
    result = ""
    for line in lines:
        if not line.endswith(("\n", "\r")):
            line += "\n\\ No newline at end of file\n"
        result += line[:room + 1]
        if len(result) > room:
            return result[:room], True
    return result, max(len(a), len(b)) > stop


def _keys(text: str) -> Counter:
    # A conservative loss guard for conventional BibTeX headers, not a full parser.
    headers = re.finditer(r"@([a-zA-Z][\w.-]*)\s*[{(]\s*([^{}\s,()]+)\s*,", text)
    return Counter(m[2] for m in headers if m[1].lower() not in {"comment", "string", "preamble"})


def _check_hash(result: dict, digest: str, expected: str | None) -> None:
    if expected is not None and expected != digest:
        raise ValueError("Source changed or expected_sha256 is invalid. Preview again.")
    result["sourceSha256"] = digest


def _single(action: str, source: Path, dest: Path | None, expected: str | None, result: dict) -> None:
    suffix = ".tex" if action == "latexindent" else ".bib"
    if source.suffix.lower() != suffix or (dest and dest.suffix.lower() != suffix):
        raise ValueError(f"{action} requires {suffix} files.")
    data = _read(source, _TEXT_LIMIT)
    _check_hash(result, hashlib.sha256(data).hexdigest(), expected)
    before = data.decode("utf-8")
    if not before.strip() or "\0" in before:
        raise ValueError("Expected a nonempty UTF-8 text file.")
    if action == "bib_nfc":
        # https://docs.python.org/3.11/library/unicodedata.html#unicodedata.normalize
        after = unicodedata.normalize("NFC", before)
        lines = [i for i, line in enumerate(before.splitlines(), 1) if not unicodedata.is_normalized("NFC", line)]
        result.update(nonNfcLines=lines[:50], nonNfcLineCount=len(lines),
                      remainingCombiningMarks=sum(bool(unicodedata.combining(ch)) for ch in after))
    else:
        with tempfile.TemporaryDirectory(prefix="po-format-") as tmp:
            work = Path(tmp)
            _write(work / ("source" + suffix), data)
            result["warnings"].extend(_exec(action, work, source.parent.resolve()))
            after = _read(work / ("result" + suffix), _TEXT_LIMIT).decode("utf-8")
        if not after.strip() or "\0" in after:
            raise RuntimeError("Formatter returned invalid text.")
    if suffix == ".bib":
        keys = _keys(before)
        if keys != _keys(after):
            raise RuntimeError("Detected a change in citation keys. Review the original bibliography manually.")
        dup = [key[:120] for key, n in keys.items() if n > 1]
        result.update(entriesDetected=sum(keys.values()), duplicateKeys=dup[:20], duplicateKeyCount=len(dup))
    output = after.encode("utf-8")
    preview, clipped = _diff(before, after, source.name)
    result.update(changed=data != output, preview=preview, previewTruncated=clipped,
                  outputSha256=hashlib.sha256(output).hexdigest(), inputBytes=len(data), outputBytes=len(output))
    if dest:
        _write(dest, output)


def _tree(root: Path) -> tuple[dict[str, bytes], list[str]]:
    if _link(root) or not root.is_dir():
        raise ValueError("arxiv_clean requires a source directory.")
    files, excluded, pending = {}, [], [root]
    remaining, count = _TREE_LIMIT, 0
    while pending:
        for p in pending.pop().iterdir():
            count += 1
            name = p.relative_to(root).as_posix()
            if count > 1000 or len(name) > 300:
                raise ValueError("Limit the paper folder to 1000 entries and 300-character relative paths.")
            if _link(p) or not (p.is_file() or p.is_dir()):
                raise ValueError(f"Symbolic links and special files are unsupported: {name}")
            if p.name.startswith(".") or (p.is_file() and p.suffix.lower() not in _ALLOWED):
                excluded.append(name)
            elif p.is_dir():
                pending.append(p)
            else:
                limit = min(_TEXT_LIMIT, remaining) if p.suffix.lower() in {".tex", ".tikz"} else remaining
                files[name] = _read(p, limit)
                remaining -= len(files[name])
    if not any("/" not in key and key.endswith(".tex") and data.strip() for key, data in files.items()):
        raise ValueError("Expected at least one nonempty .tex file at the root.")
    return files, sorted(excluded)


def _write_tree(root: Path, files: dict[str, bytes]) -> None:
    root.mkdir(mode=0o700)
    for name, data in files.items():
        p = root / name
        p.parent.mkdir(exist_ok=True, parents=True)
        _write(p, data)


def _digest(files: dict[str, bytes]) -> str:
    fingerprint = hashlib.sha256()
    for key, data in sorted(files.items()):
        fingerprint.update(key.encode("utf-8") + b"\0" + hashlib.sha256(data).digest())
    return fingerprint.hexdigest()


def _arxiv(source: Path, dest: Path | None, expected: str | None, result: dict) -> None:
    if dest and any(ancestor.samefile(source) for ancestor in dest.parents):
        raise ValueError("Choose a new output directory outside the source tree.")
    if Path(tempfile.gettempdir()).resolve().is_relative_to(source.resolve()):
        raise ValueError("Select a paper subdirectory outside the temporary workspace.")
    original, excluded = _tree(source)
    _check_hash(result, _digest(original), expected)
    with tempfile.TemporaryDirectory(prefix="po-clean-") as tmp:
        work = Path(tmp)
        _write_tree(work / "source", original)
        _exec("arxiv_clean", work, source.resolve())
        cleaned, unexpected = _tree(work / "source_arXiv")
    if unexpected or cleaned.keys() - original.keys():
        raise RuntimeError("Cleaner produced unexpected files. No copy exported.")
    removed = sorted(original.keys() - cleaned.keys())
    changed = sorted(k for k in cleaned if original[k] != cleaned[k])
    preview, clipped = "", False
    for name in changed:
        if not name.endswith((".tex", ".tikz")) or len(preview) >= _DIFF_LIMIT:
            clipped = True
            continue
        diff, partial = _diff(original[name].decode("utf-8"), cleaned[name].decode("utf-8"),
                              name, _DIFF_LIMIT - len(preview))
        preview += diff
        clipped |= partial
    result.update(inputFileCount=len(original), outputFileCount=len(cleaned), outputSha256=_digest(cleaned),
                  preview=preview, previewTruncated=clipped, changed=bool(changed or removed or excluded))
    for key, names in [("excluded", excluded), ("removed", removed), ("modified", changed), ("retained", sorted(cleaned))]:
        result[key] = names[:30]
        result[key + "Count"] = len(names)
    result["warnings"].append("Review retained files, comments and missing dependencies. Compile the copy separately.")
    if dest:
        _write_tree(dest, cleaned)


def run(args: dict) -> dict:
    action = args.get("action")
    dry = args.get("dry_run", True)
    if action not in SCHEMA["properties"]["action"]["enum"] or set(args) - SCHEMA["properties"].keys():
        raise ValueError("Unsupported action or option.")
    if not isinstance(dry, bool):
        raise ValueError("dry_run must be a JSON boolean.")
    source = _path(args.get("source_path"))
    dest = None if dry else _path(args.get("out_path"), output=True)
    result = {"action": action, "dryRun": dry, "sourcePath": str(source), "warnings": []}
    if action == "arxiv_clean":
        _arxiv(source, dest, args.get("expected_sha256"), result)
    else:
        _single(action, source, dest, args.get("expected_sha256"), result)
    result["outPath"] = str(dest) if dest else None
    return result
