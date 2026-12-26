# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""Stage graph state (pipeline_state.json), Loop resume checkpoints, and preference injection."""

from datetime import datetime, timezone
import hashlib
import json
import os
import os.path as osp
from pathlib import Path
import shutil
import threading
from typing import Any, Dict, List, Optional, Tuple

from utils.report_io import atomic_write_json


_STATE_LOCK = threading.RLock()
STATE_FILENAME = "pipeline_state.json"
OUTLINE_CHECKPOINT = ".outline_checkpoint.json"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _default_nodes(use_plotting: bool, models: Dict[str, str]) -> List[Dict[str, Any]]:
    writer = models.get("writer", "auto")
    plotting = models.get("plotting", "auto")
    reflection = models.get("reflection", "auto")
    return [
        {
            "id": "outline",
            "label": "大纲规划",
            "depends_on": [],
            "status": "pending",
            "model": writer,
            "started_at": None,
            "finished_at": None,
            "artifact": "outline.json",
            "error": None,
            "note": None,
        },
        {
            "id": "literature",
            "label": "文献调研",
            "depends_on": ["outline"],
            "status": "pending",
            "model": writer,
            "started_at": None,
            "finished_at": None,
            "artifact": "literature_agent_output/citation_map.json",
            "error": None,
            "note": None,
        },
        {
            "id": "plotting",
            "label": "科研绘图",
            "depends_on": ["outline"],
            "status": "pending" if use_plotting else "skipped",
            "model": plotting if use_plotting else "",
            "started_at": None,
            "finished_at": None,
            "artifact": "plotting_results.json",
            "error": None,
            "note": None if use_plotting else "已关闭自动绘图（使用自带配图）",
        },
        {
            "id": "writing",
            "label": "章节写作",
            "depends_on": ["literature", "plotting"],
            "status": "pending",
            "model": writer,
            "started_at": None,
            "finished_at": None,
            "artifact": "latex_writeup/raw_draft_paper.tex",
            "error": None,
            "note": None,
        },
        {
            "id": "refinement",
            "label": "润色与排版",
            "depends_on": ["writing"],
            "status": "pending",
            "model": reflection,
            "started_at": None,
            "finished_at": None,
            "artifact": "content_refinement_workdir/final_refined_paper.tex",
            "error": None,
            "note": None,
        },
        {
            "id": "compile",
            "label": "终稿 PDF",
            "depends_on": ["refinement"],
            "status": "pending",
            "model": reflection,
            "started_at": None,
            "finished_at": None,
            "artifact": "final_paper.pdf",
            "error": None,
            "note": None,
        },
    ]


def write_pipeline_state(base_dir: str, state: Dict[str, Any]) -> None:
    if not base_dir:
        return
    os.makedirs(base_dir, exist_ok=True)
    with _STATE_LOCK:
        state["updated_at"] = _utc_now()
        # Also gets through when Windows refuses to replace a file the desktop
        # app is reading: raised here, that made a finished stage run again.
        atomic_write_json(osp.join(base_dir, STATE_FILENAME), state)


def init_pipeline_state(
    base_dir: str,
    use_plotting: bool,
    resume: bool,
    models: Optional[Dict[str, str]] = None,
    input_digest: Optional[str] = None,
) -> Dict[str, Any]:
    previous = {}
    if resume:
        try:
            with open(osp.join(base_dir, STATE_FILENAME), "r", encoding="utf-8") as fh:
                loaded = json.load(fh)
            if isinstance(loaded, dict):
                previous = loaded
        except (OSError, ValueError):
            pass

    nodes = _default_nodes(use_plotting, models or {})
    if resume and (not previous.get("input_digest") or previous["input_digest"] == input_digest):
        old_nodes = previous.get("nodes")
        if isinstance(old_nodes, list):
            old_status = {
                node.get("id"): node for node in old_nodes
                if isinstance(node, dict) and isinstance(node.get("id"), str)
            }
        else:
            old_status = None  # Legacy runs only had output files.
        ready = set()
        for node in nodes:
            node_id = node["id"]
            old = old_status.get(node_id, {}) if old_status is not None else {}
            if node["status"] == "skipped":
                if old_status is None or old.get("status") == "skipped":
                    ready.add(node_id)
                continue
            if old_status is not None and old.get("status") != "completed":
                continue
            if not ready.issuperset(node["depends_on"]) or not _checkpoint_ready(base_dir, node_id):
                continue
            node.update(
                status="completed",
                started_at=old.get("started_at"),
                finished_at=old.get("finished_at"),
                note="从断点恢复",
            )
            ready.add(node_id)

    state: Dict[str, Any] = {
        "version": 1,
        "resumed": bool(resume),
        "updated_at": _utc_now(),
        "input_digest": input_digest,
        "nodes": nodes,
        "issues": previous["issues"] if isinstance(previous.get("issues"), list) else [],
    }
    write_pipeline_state(base_dir, state)
    return state


def input_fingerprint(materials_dir, template_dir, idea_filename, log_filename, cutoff):
    """Hash the run's input snapshot; live model selections do not invalidate it."""
    fingerprint = hashlib.sha256()
    fingerprint.update(json.dumps([idea_filename, log_filename, cutoff]).encode("utf-8"))
    try:
        for root in (Path(materials_dir), Path(template_dir)):
            if not root.is_dir():
                return None
            for path in sorted(root.rglob("*")):
                if not path.is_file():
                    continue
                fingerprint.update(json.dumps(path.relative_to(root).as_posix()).encode("utf-8"))
                with path.open("rb") as stream:
                    fingerprint.update(hashlib.file_digest(stream, "sha256").digest())
            fingerprint.update(b"\0")
    except OSError:
        return None
    return fingerprint.hexdigest()


def stage_completed(state: Dict[str, Any], node_id: str) -> bool:
    return any(node["id"] == node_id and node["status"] == "completed" for node in state["nodes"])


def mark_node(
    base_dir: str,
    state: Dict[str, Any],
    node_id: str,
    status: str,
    *,
    artifact: Optional[str] = None,
    error: Optional[str] = None,
    note: Optional[str] = None,
) -> None:
    now = _utc_now()
    with _STATE_LOCK:
        for node in state.get("nodes", []):
            if node.get("id") != node_id:
                continue
            node["status"] = status
            if status == "running":
                node["started_at"] = now
                node["finished_at"] = None
                node["note"] = None
            if status in ("completed", "failed", "skipped"):
                if not node.get("started_at"):
                    node["started_at"] = now
                node["finished_at"] = now
            if artifact is not None:
                node["artifact"] = artifact
            node["error"] = error
            if note is not None:
                node["note"] = note
            break
        if status in ("running", "failed"):
            invalid = {node_id}
            for node in state.get("nodes", []):
                if node.get("status") != "skipped" and invalid.intersection(node["depends_on"]):
                    node.update(status="pending", started_at=None, finished_at=None, error=None, note=None)
                    invalid.add(node["id"])
        write_pipeline_state(base_dir, state)


def add_issue(
    base_dir: str,
    state: Dict[str, Any],
    stage: str,
    message: str,
    severity: str = "error",
) -> None:
    entry = {
        "timestamp": _utc_now(),
        "stage": stage,
        "severity": severity,
        "message": str(message).strip()[:1200],
    }
    with _STATE_LOCK:
        state.setdefault("issues", []).append(entry)
        write_pipeline_state(base_dir, state)


def record_stage_failure(base_dir, state, stage, exc, attempt, max_attempts):
    from utils.providers import redact_secrets

    message = redact_secrets(f"{type(exc).__name__}: {exc}")[:1200]
    add_issue(base_dir, state, stage, f"Try {attempt}/{max_attempts}: {message}")
    mark_node(base_dir, state, stage, "failed", error=message)


def check_refined_pdf(base_dir: str, state: Dict[str, Any], pdf_path: str) -> None:
    """Raises when content refinement ended without a PDF.

    Refinement falls back to the draft's own PDF, so this means the draft does
    not compile. The same draft fails the same way in every retry and after
    every --resume: mark the writing stage failed, so the next try writes a new one.
    """
    if valid_pdf(pdf_path):
        return
    if not (shutil.which("pdflatex") or shutil.which("xelatex")):
        raise RuntimeError("LaTeX was not found (no pdflatex on PATH), so no PDF can be made. "
                           "Install TeX Live, MacTeX or MiKTeX and resume this run; the draft is kept.")
    mark_node(base_dir, state, "writing", "failed", error="The draft does not compile; it has to be written again.")
    raise RuntimeError(f"Content refinement failed to produce a PDF: {pdf_path}")


def note_missing_references(base_dir: str, state: Dict[str, Any]) -> None:
    """Warns, in the log and in pipeline_state.json, when no paper was found at all."""
    if _read_json_object(osp.join(base_dir, "literature_agent_output", "citation_map.json")) == {}:
        message = "No papers were found, so the manuscript has no references. Check the network and the scholarly sources."
        print(f"Warning: {message}")
        add_issue(base_dir, state, "literature", message, severity="warning")


def note_missing_figures(base_dir: str, state: Dict[str, Any], outline_path: str, plots: List[Dict[str, Any]]) -> None:
    """Warns, in the log and in pipeline_state.json, when planned figures could not be drawn."""
    planned = (_read_json_object(outline_path) or {}).get("plotting_plan")
    planned = len(planned) if isinstance(planned, list) else 0
    missing = planned - sum(1 for plot in plots if plot.get("image_path"))
    if missing > 0:
        message = f"{missing} of {planned} planned figures could not be drawn; the log says why."
        print(f"Warning: {message}")
        add_issue(base_dir, state, "plotting", message, severity="warning")


def _read_json_object(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def outline_checkpoint_path(base_dir: str) -> str:
    checkpoint = osp.join(base_dir, OUTLINE_CHECKPOINT)
    return checkpoint if osp.isfile(checkpoint) else osp.join(base_dir, "outline.json")


def checkpoint_ready_literature(base_dir: str) -> bool:
    lit_dir = Path(base_dir) / "literature_agent_output"
    template = lit_dir / "updated_template.tex"
    try:
        return (
            (lit_dir / "references.bib").is_file()
            and template.is_file()
            and template.stat().st_size > 0
            and bool(_read_json_object(lit_dir / "outline_v1.json"))
            and _read_json_object(lit_dir / "citation_map.json") is not None
        )
    except OSError:
        return False


def checkpoint_ready_plotting(base_dir: str) -> Tuple[bool, Optional[List[Dict[str, Any]]]]:
    path = osp.join(base_dir, "plotting_results.json")
    if not osp.isfile(path):
        return False, None
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list) and all(isinstance(item, dict) for item in data):
            figures = (Path(base_dir) / "figures").resolve()
            for item in data:
                if "image_path" not in item:
                    continue
                if not isinstance(item["image_path"], str):
                    return False, None
                image = (Path(base_dir) / item["image_path"]).resolve()
                if image.parent != figures or not image.is_file() or image.stat().st_size == 0:
                    return False, None
            return True, data
    except (OSError, ValueError):
        pass
    return False, None


def checkpoint_ready_writing(base_dir: str) -> bool:
    path = osp.join(base_dir, "latex_writeup", "raw_draft_paper.tex")
    if not osp.isfile(path):
        return False
    try:
        with open(path, "r", encoding="utf-8") as fh:
            tex = fh.read()
            return r"\begin{document}" in tex and r"\end{document}" in tex
    except (OSError, ValueError):
        return False


def valid_pdf(path: str) -> bool:
    try:
        with open(path, "rb") as stream:
            return stream.read(5) == b"%PDF-"
    except (OSError, TypeError, ValueError):
        return False


def _checkpoint_ready(base_dir: str, stage: str) -> bool:
    if stage == "outline":
        return bool(_read_json_object(outline_checkpoint_path(base_dir)))
    if stage == "literature":
        return checkpoint_ready_literature(base_dir)
    if stage == "plotting":
        return checkpoint_ready_plotting(base_dir)[0]
    if stage == "writing":
        return checkpoint_ready_writing(base_dir)
    if stage == "refinement":
        final_dir = Path(base_dir) / "content_refinement_workdir"
        try:
            pdf = final_dir / "final_refined_paper.pdf"
            updated_at = max(
                (final_dir / "final_refined_paper.tex").stat().st_mtime_ns,
                (Path(base_dir) / "latex_writeup" / "raw_draft_paper.tex").stat().st_mtime_ns,
            )
            return valid_pdf(pdf) and pdf.stat().st_mtime_ns >= updated_at
        except OSError:
            return False
    return stage == "compile" and valid_pdf(osp.join(base_dir, "final_paper.pdf"))


def effective_idea_path(base_dir: str, materials_dir: str, idea_file_path: str) -> str:
    """Returns `idea_file_path` unchanged unless `raw_materials/research_preferences.md`
    exists and is non-empty, in which case returns a combined markdown file path.
    """
    prefs_path = osp.join(materials_dir, "research_preferences.md")
    if not osp.isfile(prefs_path):
        return idea_file_path
    try:
        with open(prefs_path, "r", encoding="utf-8") as fh:
            prefs_text = fh.read().strip()
    except OSError:
        return idea_file_path
    if not prefs_text:
        return idea_file_path
    with open(idea_file_path, "r", encoding="utf-8") as fh:
        idea_text = fh.read()
    combined_path = osp.join(base_dir, ".prefs_idea_combined.md")
    with open(combined_path, "w", encoding="utf-8") as fh:
        fh.write(
            f"{idea_text.rstrip()}\n\n"
            f"---\n### Persistent Research Preferences & Long-Term Memory\n{prefs_text}\n"
        )
    return combined_path
