# Copyright 2026 PaperOrchestra Studio Contributors
# SPDX-License-Identifier: Apache-2.0
"""Read-only review prompts for local academic prose, optionally checked with Vale."""

from __future__ import annotations

from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

DESCRIPTION = (
    "Review a local Chinese/English .tex, .md or .txt manuscript for overclaims, "
    "statistical wording, placeholders and other editing cues. Offline, read-only, "
    "with optional isolated Vale. Matches are prompts for review, never proof of errors."
)
SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["source_path"],
    "properties": {
        "source_path": {"type": "string", "description": "Absolute path to a UTF-8 manuscript (1 MiB max)."},
        "engine": {"type": "string", "enum": ["builtin", "vale", "both"], "default": "builtin"},
        "limit": {"type": "integer", "minimum": 1, "maximum": 200, "default": 50},
    },
}

# Shared, original rules for Python and Vale. No manuscript content enters a regex or config.
_RULES = {
    "LongLeadIn": (
        r"\b(?:it is (?:important|worth|interesting) to (?:note|mention|emphasize) that|it is worth noting that|in order to)\b"
        r"|(?:值得|需要|有必要)(?:特别)?(?:注意|指出|强调)的是|不难看出",
        "Try stating the observation directly. Keep the qualification if it changes the meaning.",
        "试着直接写出观察结果。若引导语表明了例外或限制，请保留具体条件。",
    ),
    "GenericOpening": (
        r"\b(?:as is well known|in the ever[- ]evolving landscape of|in today's (?:rapidly )?evolving)\b"
        r"|随着[^，。\n]{1,22}的(?:快速|迅速|飞速|蓬勃)发展|众所周知|在当今[^，。\n]{0,14}时代",
        "Consider opening with the concrete problem and the limit of the existing approach.",
        "考虑从具体研究问题或现有方法的局限开始，让读者尽早了解研究动机。",
    ),
    "Placeholder": (
        r"\b(?:TODO|FIXME|TBD|citation needed|insert citation|ref needed)\b|待补(?:充|引文|引用)?|待核实|此处插入",
        "Resolve the placeholder or flag the missing information for the author.",
        "请补齐占位内容，材料不足时列为作者待办。",
    ),
    "Overclaim": (
        r"\b(?:clearly proves?|conclusively (?:proves?|demonstrates?)|beyond (?:any|all) doubt|always guarantees?)\b"
        r"|无可辩驳|毫无疑问|完全证明|彻底解决|绝对保证",
        "Check whether the evidence supports this certainty and scope.",
        "请核对证据能否支持这一确定程度及适用范围。",
    ),
    "Novelty": (
        r"\b(?:the first (?:ever )?(?:study|work|report|method) to|for the first time|never before reported)\b"
        r"|首次(?:报道|提出|发现|实现|证明)|填补了?[^。！？，\n]{0,12}空白",
        "Verify the priority claim against earlier work and define the search scope.",
        "请查对既有研究并限定首创性主张的检索范围。",
    ),
    "StatisticalClaim": (
        r"\b(?:statistically significant|highly significant|significantly (?:better|improved|higher|lower|increased|decreased))\b"
        r"|显著(?:提高|降低|改善|优于|增加|减少|差异)|具有统计学意义",
        "Check the comparison, effect size, uncertainty and statistical test where applicable.",
        "请核对比较对象、效应量和不确定性，适用时注明统计检验。",
    ),
    "VagueQuantity": (
        r"\b(?:a large number of|a substantial (?:amount|number) of|many times (?:higher|lower))\b"
        r"|大量(?:数据|样本|实验)|大幅(?:提高|降低|改善)|高出数倍",
        "Consider giving a count, denominator or measured difference.",
        "可考虑给出具体数量、分母或测得的差值。",
    ),
    "Causality": (
        r"\b(?:directly causes?|establishes? causality|causal effect of)\b|直接导致|证实了?因果关系|因果效应",
        "Check what supports a causal interpretation and whether alternatives were addressed.",
        "请核对因果解释的依据以及其他可能的解释。",
    ),
}
_REPEAT = ("Check for an unintentionally repeated word.", "请检查相邻英文单词是否误重复。")
_MAX_BYTES = 1024 * 1024
_VALE_OUTPUT = 4 * 1024 * 1024
_MARKDOWN_FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
_BLOCK = re.compile(r"<!--|\$\$|\\\[|\\begin\{(verbatim\*?|Verbatim|lstlisting|minted|comment|equation\*?|align\*?|gather\*?|displaymath)\}")
_INLINE = re.compile(r"(?<!\\)\$[^$\n]+\$|\\\([^\\\n]*\\\)|https?://\S+")
_META = re.compile(r"\\(?:cite\w*|ref|eqref|label|url|includegraphics|input|include)\*?(?:\[[^]]*\])?\{[^{}]*\}")
_CODE = re.compile(r"(`+)[^`\n]+\1")


def _load(value: str) -> tuple[Path, bytes]:
    p = Path(value) if isinstance(value, str) else Path()
    if not p.is_absolute() or ".." in p.parts or p.drive.startswith("\\\\") or p.suffix.lower() not in {
        ".tex", ".md", ".markdown", ".txt",
    }:
        raise ValueError("Choose a local, absolute .tex, .md, .markdown or .txt path.")
    if sys.platform == "darwin" and p.parts[1] in ("var", "tmp"):
        p = Path("/private").joinpath(*p.parts[1:])
    for part in (*reversed(p.parents), p):
        info = part.lstat()
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError("Symbolic links are not supported.")
    if not p.is_file() or p.stat().st_size > _MAX_BYTES:
        raise ValueError("Choose a regular file no larger than 1 MiB.")
    with p.open("rb") as f:
        data = f.read(_MAX_BYTES + 1)
    if not data.strip() or b"\0" in data or len(data) > _MAX_BYTES:
        raise ValueError("Expected nonempty UTF-8 text no larger than 1 MiB.")
    return p, data


def _prose(text: str, ext: str) -> list[str]:
    """Mask common non-prose spans without moving subsequent source columns."""
    def blank(match):
        return " " * len(match[0])

    lines = []
    fence = end = ""
    for line in text.splitlines():
        if len(lines) >= 100_000:
            raise ValueError("Limit input to 100,000 lines.")
        if len(line) > 32_000:
            raise ValueError("Split lines longer than 32000 characters before linting.")
        if ext in {".md", ".markdown"}:
            match = _MARKDOWN_FENCE.match(line)
            if fence or match:
                if not fence:
                    fence = match[1]
                elif line.strip().startswith(fence) and not line.strip().strip(fence[0]):
                    fence = ""
                lines.append("")
                continue
            line = _CODE.sub(blank, line)
        elif ext == ".tex":
            line = re.sub(r"(?<!\\)%.*", "", line)
            line = _META.sub(blank, line)
        chunks, pos = [], 0
        while pos < len(line):
            if not end:
                marker = _BLOCK.search(line, pos)
                if marker is None:
                    chunks.append(line[pos:])
                    break
                chunks.extend((line[pos:marker.start()], blank(marker)))
                end = {"<!--": "-->", "$$": "$$", "\\[": "\\]"}.get(marker[0], marker[0].replace("\\begin", "\\end"))
                pos = marker.end()
            stop = line.find(end, pos)
            if stop < 0:
                break
            chunks.append(" " * (stop + len(end) - pos))
            pos, end = stop + len(end), ""
        line = "".join(chunks)
        lines.append(_INLINE.sub(blank, line))
    return lines


def _builtin(lines: list[str]):
    rules = [(name, re.compile(pattern, re.I)) for name, (pattern, _, _) in _RULES.items()]
    for number, line in enumerate(lines, 1):
        for name, pattern in rules:
            for match in pattern.finditer(line):
                yield name, number, match.start() + 1, match[0]


def _vale(source: Path, lines: list[str]) -> list:
    """Stage fixed rules, cleaned prose and an explicit, isolated configuration."""
    search = os.get_exec_path()
    if os.name != "nt":
        search.extend(["/opt/homebrew/bin", "/usr/local/bin", str(Path.home() / ".local/bin")])
    exe = shutil.which("vale", path=os.pathsep.join(s for s in search if Path(s).is_absolute()))
    if (not exe or not Path(exe).is_absolute() or Path(exe).resolve().is_relative_to(source.resolve().parent)
            or Path(exe).parent.resolve().is_relative_to(source.resolve().parent)):
        raise RuntimeError("Vale unavailable outside the source folder. Install a trusted Vale CLI or use builtin.")
    with tempfile.TemporaryDirectory(prefix="po-vale-") as tmp:
        work = Path(tmp)
        styles = work / "styles" / "Studio"
        styles.mkdir(parents=True)
        # https://docs.vale.sh/topics/.vale.ini#search
        (work / ".vale.ini").write_text("StylesPath = styles\nMinAlertLevel = suggestion\n\n[*]\nBasedOnStyles = Studio\n",
                                       encoding="utf-8")
        # https://docs.vale.sh/checks/existence#raw and https://docs.vale.sh/checks/repetition
        for name, (pattern, review, _) in _RULES.items():
            rule = ("extends: existence\nlevel: warning\nignorecase: true\nmessage: " + json.dumps(review) +
                    "\nraw:\n  - " + json.dumps(pattern, ensure_ascii=False) + "\n")
            (styles / (name + ".yml")).write_text(rule, encoding="utf-8")
        (styles / "Repetition.yml").write_text(
            "extends: repetition\nlevel: suggestion\nignorecase: true\nmessage: Repeated word.\ntokens:\n  - '[A-Za-z]{2,}'\n",
            encoding="utf-8")
        (work / "draft.txt").write_bytes("\n".join(lines).encode("utf-8"))
        env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR") if k in os.environ}
        env.update(HOME=tmp, USERPROFILE=tmp, XDG_CONFIG_HOME=tmp, LOCALAPPDATA=tmp, TMPDIR=tmp, TMP=tmp, TEMP=tmp)
        with tempfile.TemporaryFile(dir=tmp) as log:
            try:
                proc = subprocess.run(
                    [exe, "--config=.vale.ini", "--no-global", "--output=JSON", "--ignore-syntax", "draft.txt"],
                    cwd=tmp, env=env, stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdout=log, timeout=25)
            except (subprocess.TimeoutExpired, OSError) as e:
                raise RuntimeError("Vale failed to launch or timed out.") from e
            if proc.returncode or log.tell() > _VALE_OUTPUT:
                raise RuntimeError("Vale failed or returned over 4 MiB. Check the CLI version or lint a shorter file.")
            log.seek(0)
            try:
                payload = json.load(log)
                if not isinstance(payload, dict) or set(payload) - {"draft.txt"}:
                    raise ValueError
                hits = []
                for row in payload.get("draft.txt", []):
                    name = row["Check"].removeprefix("Studio.")
                    number, col, phrase = row["Line"], row["Span"][0], row["Match"]
                    if (name not in _RULES and name != "Repetition") or not 1 <= number <= len(lines):
                        raise ValueError
                    if col < 1 or not phrase or not lines[number - 1].startswith(phrase, col - 1):
                        raise ValueError
                    hits.append((name, number, col, phrase))
                return hits
            except (TypeError, ValueError, AttributeError, KeyError, IndexError) as e:
                raise RuntimeError("Vale returned an invalid report or unmappable coordinates.") from e


def run(args: dict) -> dict:
    engine = args.get("engine", "builtin")
    limit = args.get("limit", 50)
    if engine not in SCHEMA["properties"]["engine"]["enum"] or set(args) - SCHEMA["properties"].keys():
        raise ValueError("Unsupported engine or option.")
    if type(limit) is not int or not 1 <= limit <= 200:
        raise ValueError("limit must be an integer from 1 to 200.")
    source, data = _load(args.get("source_path"))
    lines = _prose(data.decode("utf-8-sig"), source.suffix.lower())
    hits, ran, warnings = {}, [], []
    if engine in ("builtin", "both"):
        for hit in _builtin(lines):
            if len(hits) >= 10_000:
                raise ValueError("Over 10,000 matches. Lint a shorter section.")
            hits[hit] = ["builtin"]
        ran.append("builtin")
    if engine in ("vale", "both"):
        try:
            for hit in _vale(source, lines):
                hits.setdefault(hit, []).append("vale")
            ran.append("vale")
        except RuntimeError as e:
            if engine == "vale":
                raise
            warnings.append(str(e))
    issues = []
    for hit in sorted(hits, key=lambda h: (h[1], h[2], h[0]))[:limit]:
        name, number, col, phrase = hit
        en, zh = _REPEAT if name == "Repetition" else _RULES[name][1:]
        issues.append({"rule": name, "line": number, "column": col, "match": phrase[:100],
                       "review": zh if re.search(r"[\u3400-\u9fff]", phrase) else en, "engines": hits[hit]})
    return {"sourcePath": str(source), "sourceSha256": hashlib.sha256(data).hexdigest(),
            "ran": ran, "status": "partial" if warnings else "completed", "warnings": warnings,
            "issueCount": len(hits), "counts": dict(Counter(hit[0] for hit in hits)),
            "issues": issues, "truncated": len(hits) > limit,
            "notice": "Review prompts only. Matches and their absence do not verify evidence or scientific validity."}
