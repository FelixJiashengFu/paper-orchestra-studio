"""Verify the release files against the checked-out tag before publication or after download."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "plugins" / "scripts"))
import platforms as P  # noqa: E402


def require(ok: bool, message: str) -> None:
    if not ok:
        raise ValueError(message)


def check_zip(path: Path, manifest: str | None, version: str, expected: dict[str, Path]) -> None:
    with zipfile.ZipFile(path) as archive:
        members = archive.namelist()
        require(len(members) == len(set(members)), f"Duplicate entries in {path.name}")
        for name in members:
            item = PurePosixPath(name)
            require(not item.is_absolute() and "\\" not in name and ":" not in name and
                    not set(item.parts).intersection({"..", ".env", "providers.json", ".git", ".venv",
                                                      "__pycache__", "node_modules", "desktop_runs"}) and
                    item.suffix.lower() not in (".sqlite", ".db", ".pyc", ".key", ".pem"),
                    f"Unexpected release entry in {path.name}: {name}")
        require(archive.testzip() is None, f"CRC check failed in {path.name}")
        if manifest:
            require(json.loads(archive.read(manifest))["version"] == version, f"Wrong version in {path.name}")
        for name, source in expected.items():
            have = archive.read(name).replace(b"\r\n", b"\n")
            want = source.read_bytes().replace(b"\r\n", b"\n")
            require(have == want, f"Outdated {name} in {path.name}")
    print(f"OK {path.name} ({len(members)} entries)")


def check(tag: str, dist: Path, packages_only: bool = False) -> None:
    require(bool(re.fullmatch(r"v\d+\.\d+\.\d+(?:[-.][\w.-]+)?", tag)), f"Invalid tag {tag!r}")
    version = tag[1:]
    desktop = ROOT / "paper-orchestra-desktop"
    app = json.loads((desktop / "package.json").read_text("utf-8"))["version"]
    require(app == json.loads((desktop / "src-tauri/tauri.conf.json").read_text("utf-8"))["version"],
            "Desktop version mismatch")
    common = {f"server/{p.name}": p for p in P.SHARED_SERVER.parent.glob("*.py")}
    common.update({f"assets/ui/{file}": P.SHARED_UI_DIR / file for file in P.UI_FILES})
    base = f"paper-orchestra-studio-{version}"
    pane = ROOT / "plugins/claude-code-pane"
    examples = ROOT / "docs/examples"
    packages = {
        f"{base}-{platform.key}.zip": (platform.manifests[0], common)
        for platform in P.PLATFORMS.values()
    }
    packages.update({
        f"{base}.mcpb": ("manifest.json", common),
        f"{base}.plugin": (".claude-plugin/plugin.json", common),
        f"paper-orchestra-pane-{version}.zip": (".claude-plugin/plugin.json", {
            name: pane / name for name in ("hooks/hooks.json", "hooks/register.tsx", "types/index.d.ts")
        }),
        f"PaperOrchestra-Writing-Examples-{tag}.zip": (None, {
            f"PaperOrchestra-Writing-Examples/{p.name}": p for p in examples.glob("*.md")
        }),
        f"PaperOrchestra-Backend-{tag}.zip": (None, {
            "PaperOrchestra-Backend/paper-orchestra/tools/check_writing.py": ROOT / "paper-orchestra/tools/check_writing.py",
            "PaperOrchestra-Backend/setup-backend.ps1": ROOT / "scripts/setup-backend.ps1",
            "PaperOrchestra-Backend/setup-backend.sh": ROOT / "scripts/setup-backend.sh",
        }),
        f"PaperOrchestra-LiveWorkbench-{tag}.zip": (None, {
            f"PaperOrchestra-LiveWorkbench/{p}": ROOT / "integrations/live-workbench" / p
            for p in ("public/index.html", "server.mjs", "start-panel.cmd", "start-panel.command")
        }),
    })
    installers = {f"PaperOrchestra-Studio_{app}_x64-setup.exe", f"PaperOrchestra-Studio_{app}_universal.dmg"}
    full = set(packages) | installers
    required = set(packages) if packages_only else full
    found = {p.name for p in dist.iterdir() if p.is_file()} - {"SHA256SUMS.txt"}
    require(found == required, f"Missing {required - found}. Unexpected {found - required}.")
    for name, (manifest, files) in packages.items():
        check_zip(dist / name, manifest, version, files)
    if not packages_only:
        for name in installers:
            with (dist / name).open("rb") as fp:
                if name.endswith(".dmg"):
                    fp.seek(-512, 2)
                    require(fp.read(4) == b"koly", "Missing UDIF trailer")
                else:
                    require(fp.read(2) == b"MZ", "Missing Windows executable header")
            print(f"OK {name}")
    published = full | {"SHA256SUMS.txt"}
    for md in ("README.md", "README.en.md", f"docs/releases/{tag}.md"):
        text = (ROOT / md).read_text("utf-8")
        urls = re.findall(r"releases/download/([^/]+)/([^)\s]+)", text)
        require({t for t, _ in urls} == {tag}, f"Check release tag in {md}")
        require({file for _, file in urls} == published, f"Check download list in {md}")
    sums = dist / "SHA256SUMS.txt"
    if sums.is_file():
        lines = sums.read_text("utf-8").splitlines()
        expected = {name: digest for digest, name in (s.split("  ", 1) for s in lines)}
        require(set(expected) == found and len(lines) == len(found), "Incomplete or duplicate checksum list")
        for name, digest in expected.items():
            require(hashlib.sha256((dist / name).read_bytes()).hexdigest() == digest, f"Hash mismatch for {name}")
        print(f"OK {len(lines)} SHA-256 checksums")
    print(f"Verified {len(found)} artifacts and all download links for {tag}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("dist", type=Path)
    parser.add_argument("--packages-only", action="store_true", help="Check the packages job before installers arrive")
    args = parser.parse_args()
    check(args.tag, args.dist, args.packages_only)
