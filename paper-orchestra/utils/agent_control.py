"""Live control and activity log for subscription mode (the agent CLI providers).

The agent panel (tools/agent_panel.py) and a running pipeline talk through two
small files, so a setting changed in the panel applies to the very next model
call of a run that is already going, and the panel sees every call as it
happens:

    control file   <state dir>/agent_control.json   written by the panel, read before every call
    activity log   <state dir>/agent_activity.jsonl appended by every call (start and end)

<state dir> is PO_AGENT_STATE_DIR, else ~/.paper-orchestra. The files hold
settings and call metadata only (model, effort, step, duration, token counts,
the first line of an error): never a prompt, an answer or a credential.

Control file shape:
    {"paused": false,
     "agents": {"antigravity": {"model": "gemini-4-neon-high", "effort": "low"}, ...},
     "updated": "2026-12-03T05:30:00Z"}

An empty or missing value means "no override": the model then comes from the
model ref / <P>_DEFAULT_MODEL / the CLI's own setting, and the effort from
PO_<P>_REASONING_EFFORT, exactly as without the panel.

Everything here is best effort: a missing, unreadable or half-written file
never stops a call.
"""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from typing import Any, Dict, Iterator, List, Optional

CONTROL_NAME = "agent_control.json"
ACTIVITY_NAME = "agent_activity.jsonl"
_MAX_ACTIVITY_BYTES = 4 * 1024 * 1024  # trimmed to the newest half beyond this
PAUSE_POLL_SECONDS = 2.0

_lock = threading.Lock()
_cache: Dict[str, Any] = {"path": "", "mtime": -1.0, "data": {}}
_local = threading.local()


def state_dir() -> str:
    folder = os.getenv("PO_AGENT_STATE_DIR", "").strip() or os.path.join(os.path.expanduser("~"), ".paper-orchestra")
    return os.path.abspath(os.path.expanduser(folder))


def control_path() -> str:
    return os.path.join(state_dir(), CONTROL_NAME)


def activity_path() -> str:
    return os.path.join(state_dir(), ACTIVITY_NAME)


def _now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---------------------------------------------------------------- control file

def read_control() -> Dict[str, Any]:
    """The panel's settings ({} when there are none). Re-read only when the file changes."""
    path = control_path()
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        return {}
    with _lock:
        if _cache["path"] == path and _cache["mtime"] == mtime:
            return _cache["data"]
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        data = data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}  # half-written or hand-edited badly: no override this time
    with _lock:
        _cache.update(path=path, mtime=mtime, data=data)
    return data


def write_control(data: Dict[str, Any]) -> Dict[str, Any]:
    """Validates and atomically replaces the control file; returns what was written."""
    clean: Dict[str, Any] = {"paused": bool(data.get("paused")), "agents": {}, "updated": _now()}
    for name, cfg in (data.get("agents") or {}).items():
        if not isinstance(cfg, dict):
            continue
        entry = {k: str(cfg.get(k) or "").strip()[:120] for k in ("model", "effort")}
        if any(entry.values()):
            clean["agents"][str(name)[:40]] = entry
    os.makedirs(state_dir(), exist_ok=True)
    path = control_path()
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(clean, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)
    return clean


def agent_override(name: str) -> Dict[str, str]:
    """{"model": ..., "effort": ...} the panel set for this CLI (values may be "")."""
    cfg = (read_control().get("agents") or {}).get(name) or {}
    if not isinstance(cfg, dict):
        return {"model": "", "effort": ""}
    return {"model": str(cfg.get("model") or "").strip(), "effort": str(cfg.get("effort") or "").strip()}


def is_paused() -> bool:
    return bool(read_control().get("paused"))


def wait_while_paused(name: str, task: str = "") -> float:
    """Blocks before a call while the panel says pause; returns the seconds waited."""
    if not is_paused():
        return 0.0
    started = time.time()
    log_event({"event": "paused", "cli": name, "task": task})
    while is_paused():
        time.sleep(PAUSE_POLL_SECONDS)
    waited = time.time() - started
    log_event({"event": "resumed", "cli": name, "task": task, "waited_s": round(waited, 1)})
    return waited


# ------------------------------------------------------------ current pipeline step

def set_current_task(task: str) -> None:
    """Remembers the pipeline step this thread is resolving a model for (outline, peer_review, ...)."""
    _local.task = task or ""


def current_task() -> str:
    return getattr(_local, "task", "") or ""


# ---------------------------------------------------------------- activity log

def log_event(event: Dict[str, Any]) -> None:
    """Appends one event line. Never raises."""
    try:
        os.makedirs(state_dir(), exist_ok=True)
        path = activity_path()
        line = json.dumps({"ts": _now(), "t": round(time.time(), 3), "pid": os.getpid(), **event},
                          ensure_ascii=False)
        with _lock:
            with open(path, "a", encoding="utf-8") as f:
                f.write(line + "\n")
            if os.path.getsize(path) > _MAX_ACTIVITY_BYTES:
                _trim(path)
    except Exception:
        pass


def _trim(path: str) -> None:
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()
    keep = lines[len(lines) // 2:]
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.writelines(keep)
    os.replace(tmp, path)


def call_started(cli: str, model: str, effort: str, task: str, prompt_chars: int) -> str:
    call_id = uuid.uuid4().hex[:12]
    log_event({"event": "start", "id": call_id, "cli": cli, "model": model or "", "effort": effort or "",
               "task": task, "prompt_chars": prompt_chars})
    return call_id


def call_finished(call_id: str, ok: bool, seconds: float, usage: Optional[Dict[str, int]] = None,
                  error: str = "") -> None:
    usage = usage or {}
    log_event({"event": "end", "id": call_id, "ok": bool(ok), "secs": round(seconds, 2),
               "input_tokens": int(usage.get("input_tokens") or 0),
               "output_tokens": int(usage.get("output_tokens") or 0),
               "cached_tokens": int(usage.get("cached_tokens") or 0),
               "error": (error or "").strip().splitlines()[0][:300] if error else ""})


def read_events(limit_bytes: int = 1024 * 1024) -> Iterator[Dict[str, Any]]:
    """Events from the end of the activity log (the newest `limit_bytes`)."""
    path = activity_path()
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            if size > limit_bytes:
                f.seek(size - limit_bytes)
                f.readline()  # drop the partial first line
            raw = f.read().decode("utf-8", errors="replace")
    except OSError:
        return iter(())
    out: List[Dict[str, Any]] = []
    for line in raw.splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        if isinstance(ev, dict):
            out.append(ev)
    return iter(out)


def summarize(events: Iterator[Dict[str, Any]], since: float = 0.0, stale_after: float = 7200.0) -> Dict[str, Any]:
    """Calls (joined start/end), the ones still running, and totals since `since` (epoch seconds)."""
    calls: Dict[str, Dict[str, Any]] = {}
    order: List[str] = []
    paused: Dict[int, Dict[str, Any]] = {}
    for ev in events:
        t = float(ev.get("t") or 0)
        if t < since:
            continue
        kind = ev.get("event")
        if kind == "start" and ev.get("id"):
            calls[ev["id"]] = {**ev, "status": "running"}
            order.append(ev["id"])
        elif kind == "end" and ev.get("id") in calls:
            c = calls[ev["id"]]
            c.update({k: ev.get(k) for k in ("ok", "secs", "input_tokens", "output_tokens", "cached_tokens", "error")})
            c["status"] = "ok" if ev.get("ok") else "error"
            c["t_end"] = t
        elif kind == "paused":
            paused[int(ev.get("pid") or 0)] = ev
        elif kind == "resumed":
            paused.pop(int(ev.get("pid") or 0), None)
    now = time.time()
    for c in calls.values():
        if c["status"] == "running" and now - float(c.get("t") or 0) > stale_after:
            c["status"] = "lost"  # the process ended without writing an end line
    done = [calls[i] for i in order if calls[i]["status"] in ("ok", "error")]
    totals = {
        "calls": len(done),
        "errors": sum(1 for c in done if c["status"] == "error"),
        "input_tokens": sum(int(c.get("input_tokens") or 0) for c in done),
        "output_tokens": sum(int(c.get("output_tokens") or 0) for c in done),
        "cached_tokens": sum(int(c.get("cached_tokens") or 0) for c in done),
        "seconds": round(sum(float(c.get("secs") or 0) for c in done), 1),
    }
    by_task: Dict[str, Dict[str, Any]] = {}
    for c in done:
        row = by_task.setdefault(c.get("task") or "?", {"calls": 0, "seconds": 0.0, "input_tokens": 0,
                                                         "output_tokens": 0})
        row["calls"] += 1
        row["seconds"] = round(row["seconds"] + float(c.get("secs") or 0), 1)
        row["input_tokens"] += int(c.get("input_tokens") or 0)
        row["output_tokens"] += int(c.get("output_tokens") or 0)
    return {
        "running": [calls[i] for i in order if calls[i]["status"] == "running"],
        "recent": [calls[i] for i in order][-60:][::-1],
        "totals": totals,
        "by_task": by_task,
        "paused_waiting": list(paused.values()),
    }
