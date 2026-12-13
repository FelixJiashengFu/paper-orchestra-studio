"""Produce and verify a small, self-contained BagIt 1.0 profile. No extraction or uploads."""

from __future__ import annotations

from contextlib import nullcontext
import hashlib
import os
from pathlib import Path
import re
import stat
import struct
import unicodedata
import zipfile
import zlib

_MAX_FILES = 256
_MAX_FILE = 128 * 1024**2
_MAX_TOTAL = 256 * 1024**2
_MAX_ARCHIVE = _MAX_TOTAL + 4 * 1024**2
_CHUNK = 256 * 1024
_ALGORITHMS = ("sha256", "sha512")
_TAGS = {"bagit.txt", "bag-info.txt"} | {
    f"{kind}-{alg}.txt" for kind in ("manifest", "tagmanifest") for alg in _ALGORITHMS
}
_WARNING = (
    "Review file contents, metadata, identifiers, consent and redistribution rights before sharing. "
    "Filename screening cannot detect all secrets. Checksums verify integrity, not authorship."
)
DESCRIPTION = (
    "Preview, create or verify a local BagIt 1.0 research ZIP with SHA-256 and SHA-512 manifests. "
    "Preview/create require run_dir and an explicit files list. Create writes only a new bundle_path. "
    "Verify reads a Studio-format ZIP without extracting, executing or downloading files. " + _WARNING
)
SCHEMA = {
    "type": "object",
    "properties": {
        "action": {"type": "string", "enum": ["preview", "create", "verify"]},
        "run_dir": {"type": "string", "description": "Directory containing all explicitly selected files."},
        "files": {"type": "array", "items": {"type": "string"}, "minItems": 1, "maxItems": _MAX_FILES,
                  "uniqueItems": True, "description": "Relative file names using /. No directories or globs."},
        "bundle_path": {"type": "string", "description": "New .zip for create, existing .zip for verify."},
        "expected_manifest_sha256": {"type": "string", "pattern": "^[a-fA-F0-9]{64}$",
                                     "description": "Optional pinned manifestSha256 from preview or trusted source."},
    },
    "required": ["action"],
    "additionalProperties": False,
}

_RESERVED = re.compile(r"(?:aux|con|prn|nul|com[0-9]|lpt[0-9])(?:\..*)?$")
_SENSITIVE = re.compile(
    r"(?:^|[._-])(?:env|providers|auth|cookies?|credentials?|passwords?|secrets?|tokens?|"
    r"authorized_keys|known_hosts|api[_-]?keys?|private[_-]?keys?|id_rsa|id_ecdsa|id_ed25519|id_dsa)(?:[._-]|$)"
    r"|\.(?:pem|key|p12|pfx|jks|kdbx|keystore|sqlite3?|db|log)(?:$|[.-])"
)


def _check_names(names: list) -> None:
    """Enforce a portable, explicit set, including files read from ZIP metadata."""
    if not isinstance(names, list) or not 1 <= len(names) <= _MAX_FILES:
        raise ValueError(f"Select 1–{_MAX_FILES} individual relative file names")
    seen = set()
    for name in names:
        if not isinstance(name, str) or not name or len(name.encode("utf-8")) > 512:
            raise ValueError("Expected a nonempty relative file name up to 512 UTF-8 bytes")
        key = unicodedata.normalize("NFKC", name).casefold()
        # Percent signs differ between RFC 8493 and some readers. Use their safe intersection.
        if key.count("/") != name.count("/") or re.search(r'[\\:*?"<>|%\[\]]', key) or any(
            unicodedata.category(c).startswith("C") or c in "\u2028\u2029" for c in key
        ):
            raise ValueError("Unsupported or nonportable file name")
        for part in key.split("/"):
            if (not part or part.startswith(".") or part.endswith(".") or part.strip() != part
                    or _RESERVED.fullmatch(part) or _SENSITIVE.search(part)):
                raise ValueError("Refused unsafe, hidden or sensitive path")
        if key in seen:
            raise ValueError("Duplicate or colliding paths")
        seen.add(key)
    for name in seen:
        parts = name.split("/")
        if any("/".join(parts[:i]) in seen for i in range(1, len(parts))):
            raise ValueError("File and directory paths collide")


def _digest(stream, size: int, dest=None) -> dict:
    hashes = {alg: hashlib.new(alg) for alg in _ALGORITHMS}
    count = 0
    while chunk := stream.read(_CHUNK):
        count += len(chunk)
        if count > size:
            raise ValueError("File size changed while reading")
        for digest in hashes.values():
            digest.update(chunk)
        if dest is not None:
            dest.write(chunk)
    if count != size:
        raise ValueError("Truncated or changed file")
    return {name: digest.hexdigest() for name, digest in hashes.items()}


def _tags(records: dict) -> dict[str, bytes]:
    """RFC 8493 §§2.1–2.4. Tag manifests cover both payload manifests and all other non-tagmanifest files."""
    total = sum(row["bytes"] for row in records.values())
    tags = {
        "bagit.txt": b"BagIt-Version: 1.0\nTag-File-Character-Encoding: UTF-8\n",
        "bag-info.txt": f"Payload-Oxum: {total}.{len(records)}\n".encode("ascii"),
    }
    for alg in _ALGORITHMS:
        tags[f"manifest-{alg}.txt"] = "".join(
            f"{records[name][alg]}  data/{name}\n" for name in sorted(records)
        ).encode("utf-8")
    non_manifests = sorted(tags)
    for alg in _ALGORITHMS:
        tags[f"tagmanifest-{alg}.txt"] = "".join(
            f"{hashlib.new(alg, tags[name]).hexdigest()}  {name}\n" for name in non_manifests
        ).encode("utf-8")
    return tags


def _member(name: str) -> zipfile.ZipInfo:
    # Fixed timestamps and permissions keep absolute paths, usernames and local file modes out.
    info = zipfile.ZipInfo(name)
    info.create_system = 3
    info.external_attr = (stat.S_IFREG | 0o600) << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    return info


def _source_files(root: Path, names: list, archive: zipfile.ZipFile | None) -> dict:
    if root.is_symlink() or not root.is_dir():
        raise ValueError("run_dir must be a real directory")
    root = root.resolve()
    if {".ssh", ".gnupg", ".aws", ".azure", ".kube", "keychains"} & {p.casefold() for p in root.parts}:
        raise ValueError("Refused a credential directory as run_dir")
    records = {}
    total = 0
    for name in sorted(names):
        path = root / name
        if path.resolve() != path or any(p.is_symlink() for p in [path, *path.parents] if p.is_relative_to(root)):
            raise ValueError("Source file must remain under run_dir without symbolic links")
        before = path.lstat()
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            raise ValueError("Only regular, single-link files can be included")
        total += before.st_size
        if before.st_size > _MAX_FILE or total > _MAX_TOTAL:
            raise ValueError("Payload size limit exceeded")
        with path.open("rb") as src:
            opened = os.fstat(src.fileno())
            if not os.path.samestat(before, opened) or path.resolve() != path:
                raise ValueError("Source changed during selection")
            target = archive.open(_member("data/" + name), "w") if archive else nullcontext()
            with target as dest:
                hashes = _digest(src, opened.st_size, dest)
            if opened.st_size != before.st_size or os.fstat(src.fileno()).st_mtime_ns != before.st_mtime_ns:
                raise ValueError("Source changed while creating bundle")
        records[name] = {"bytes": opened.st_size, **hashes}
    return records


def _check_zip_limits(stream) -> None:
    # Limit central directory allocation *before* ZipFile builds its per-member objects.
    # Studio writes single-disk, non-ZIP64 archives with no comment.
    size = os.fstat(stream.fileno()).st_size
    if not 22 <= size <= _MAX_ARCHIVE:
        raise ValueError("Invalid or oversized archive")
    stream.seek(-22, 2)
    signature, disk, start, count, total, length, offset, comment = struct.unpack("<4s4H2IH", stream.read(22))
    if (signature != b"PK\x05\x06" or disk or start or count != total or comment
            or total > _MAX_FILES + len(_TAGS) or length > 512 * 1024 or offset + length != size - 22):
        raise ValueError("Unsupported ZIP directory or member count")


def _verify(stream) -> tuple[dict, list]:
    """Check the exact emitted profile. Never extract members or follow fetch.txt links."""
    _check_zip_limits(stream)
    with zipfile.ZipFile(stream) as archive:
        infos = archive.infolist()
        entries = {info.filename: info for info in infos}
        if len(entries) != len(infos) or not _TAGS.issubset(entries):
            raise ValueError("Duplicate entries or missing BagIt tags")
        for name, info in entries.items():
            mode = stat.S_IFMT(info.external_attr >> 16)
            if (info.orig_filename != name or mode not in (0, stat.S_IFREG) or info.is_dir()
                    or info.flag_bits & 1 or info.compress_type not in (zipfile.ZIP_DEFLATED, zipfile.ZIP_STORED)
                    or info.file_size > (_MAX_FILE if name.startswith("data/") else 256 * 1024)
                    or (name not in _TAGS and not name.startswith("data/"))):
                raise ValueError("Unsafe, unsupported or oversized ZIP entry")
        names = [n[5:] for n in entries if n.startswith("data/")]
        _check_names(names)
        if sum(entries["data/" + n].file_size for n in names) > _MAX_TOTAL:
            raise ValueError("Payload size limit exceeded")
        records = {}
        for name in sorted(names):
            info = entries["data/" + name]
            with archive.open(info) as member:
                records[name] = {"bytes": info.file_size, **_digest(member, info.file_size)}
        # Rebuild from the actual data/ members. This catches unlisted and missing files,
        # duplicated manifest lines, malformed checksums and tampered tag files.
        mismatches = [name for name, expected in _tags(records).items() if archive.read(name) != expected]
        return records, mismatches


def _summary(action: str, records: dict, expected: str, issues: list) -> dict:
    digest = hashlib.sha256(_tags(records)["manifest-sha256.txt"]).hexdigest()
    if expected and expected != digest:
        issues.append("expected_manifest_sha256")
    return {
        "ok": not issues, "action": action, "format": "BagIt 1.0",
        "fileCount": len(records), "payloadBytes": sum(row["bytes"] for row in records.values()),
        "files": [{"path": name, "bytes": row["bytes"], "sha256": row["sha256"]}
                  for name, row in records.items()],
        "manifestSha256": digest, "issues": issues, "warning": _WARNING,
    }


def run(args: dict) -> dict:
    action = args.get("action")
    if action not in ("preview", "create", "verify") or set(args) - SCHEMA["properties"].keys():
        raise ValueError("Expected preview, create or verify with supported parameters")
    expected = args.get("expected_manifest_sha256", "")
    if "expected_manifest_sha256" in args and (
        not isinstance(expected, str) or not re.fullmatch("[0-9a-fA-F]{64}", expected)
    ):
        raise ValueError("Invalid SHA-256 pin")
    expected = expected.lower()
    for field in ("run_dir", "bundle_path"):
        if field in args and (not isinstance(args[field], str) or not args[field].strip()):
            raise ValueError(f"Provide a nonempty {field}")
    if action != "verify":
        if "run_dir" not in args:
            raise ValueError("Provide run_dir and files")
        root, names = Path(args["run_dir"]).expanduser(), args.get("files")
        _check_names(names)
        if action == "preview":
            return _summary(action, _source_files(root, names, None), expected, [])
    elif "run_dir" in args or "files" in args:
        raise ValueError("Verification reads only bundle_path")
    path = Path(args.get("bundle_path", "")).expanduser()
    if path.suffix.lower() != ".zip" or path.is_symlink():
        raise ValueError("Provide a .zip bundle_path without symbolic links")
    if action == "verify":
        if not path.is_file():
            raise ValueError("Expected an existing .zip file")
        try:
            with path.open("rb") as stream:
                records, issues = _verify(stream)
            report = _summary(action, records, expected, issues)
            return dict(report, valid=report["ok"], bundleName=path.name)
        except (ValueError, zipfile.BadZipFile, NotImplementedError, EOFError, zlib.error, struct.error) as exc:
            return {"ok": False, "action": action, "valid": False, "issues": [str(exc)], "warning": _WARNING}
    if path.exists():
        raise FileExistsError("Use a new bundle_path. Existing files are never overwritten.")
    # Exclusive creation, with private file permissions where supported. Remove only our own
    # incomplete file on failure. No staging copy of the run is made.
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR | getattr(os, "O_BINARY", 0), 0o600)
    created = os.fstat(fd)
    try:
        with os.fdopen(fd, "w+b") as stream:
            with zipfile.ZipFile(stream, "w", allowZip64=False) as archive:
                records = _source_files(root, names, archive)
                for name, data in _tags(records).items():
                    archive.writestr(_member(name), data)
            report = _summary(action, records, expected, [])
            if not report["ok"]:
                raise ValueError("Payload differs from expected_manifest_sha256. Preview again.")
            stream.flush()
            reread, issues = _verify(stream)
            if issues or records != reread:
                raise ValueError("Bundle read-back failed")
        return dict(report, valid=True, bundleName=path.name)
    except BaseException:
        if path.exists() and os.path.samestat(path.lstat(), created):
            path.unlink()
        raise
