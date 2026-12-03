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

Everything here is best effort: a missing, unreadable, half-written or
wrongly shaped file never stops a call; it only means "no override".

The live workbench (integrations/live-workbench/agent-control.mjs) reads and
writes the same two files; keep the shapes in step.
"""

from __future__ import annotations

import json
import os
import re
import sys
import threading
import time
import uuid
from typing import Any, Dict, Iterator, List, Optional

CONTROL_NAME = "agent_control.json"
ACTIVITY_NAME = "agent_activity.jsonl"
_MAX_ACTIVITY_BYTES = 4 * 1024 * 1024  # trimmed to the newest half beyond this
PAUSE_POLL_SECONDS = 2.0
# A model id the panel may set: one word of these characters. Nothing a shell
# (cmd.exe runs npm's .cmd shims) treats specially: no & | < > ^ % " ! or spaces.
MODEL_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,119}$")

_lock = threading.Lock()
_write_lock = threading.Lock()
_local = threading.local()
_pause_state = {"waiting": 0, "announced": False}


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

def normalize_control(data: Any) -> Dict[str, Any]:
    """{"paused": bool, "agents": {name: {"model", "effort"}}, "updated": str} from whatever the file held."""
    out: Dict[str, Any] = {"paused": False, "agents": {}, "updated": ""}
    if not isinstance(data, dict):
        return out
    out["paused"] = data.get("paused") is True  # "false" or 1 typed by hand is not a pause
    out["updated"] = data.get("updated") if isinstance(data.get("updated"), str) else ""
    agents = data.get("agents")
    for name, cfg in (agents.items() if isinstance(agents, dict) else ()):
        if not isinstance(cfg, dict):
            continue
        entry = {k: (cfg.get(k).strip()[:120] if isinstance(cfg.get(k), str) else "") for k in ("model", "effort")}
        if any(entry.values()):
            out["agents"][str(name)[:40]] = entry
    return out


def read_control() -> Dict[str, Any]:
    """The panel's settings, shape checked. Read afresh each time: the file is a few hundred bytes,
    and a cache keyed on the modification time misses two writes within one clock tick."""
    try:
        with open(control_path(), "r", encoding="utf-8") as f:
            return normalize_control(json.load(f))
    except (OSError, ValueError):
        return normalize_control({})  # missing, half-written or hand-edited badly: no override


def write_control(data: Dict[str, Any]) -> Dict[str, Any]:
    """Validates and atomically replaces the control file; returns what was written."""
    clean = normalize_control({**data, "paused": bool(data.get("paused"))})
    clean["updated"] = _now()
    os.makedirs(state_dir(), exist_ok=True)
    path = control_path()
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.{uuid.uuid4().hex[:8]}.tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(clean, f, ensure_ascii=False, indent=2)
        for attempt in range(20):
            try:
                os.replace(tmp, path)
                break
            except PermissionError:
                # Windows refuses the swap while a reader has the file open; that lasts milliseconds.
                if attempt == 19:
                    raise
                time.sleep(0.025 + attempt * 0.01)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass
    return clean


def update_control(change: Any) -> Dict[str, Any]:
    """Read, change and write the control file under one lock (two panel requests at once lose nothing).
    `change` gets a dict {"paused", "agents"} to modify in place."""
    with _write_lock:
        current = read_control()
        data = {"paused": current["paused"], "agents": dict(current["agents"])}
        change(data)
        return write_control(data)


def agent_override(name: str) -> Dict[str, str]:
    """{"model": ..., "effort": ...} the panel set for this CLI (values may be "").
    A model id that is not one plain word is ignored, so a hand-edited file cannot
    put shell syntax on a command line."""
    cfg = read_control()["agents"].get(name) or {}
    model = cfg.get("model", "")
    return {"model": model if MODEL_ID_RE.match(model or "") else "", "effort": cfg.get("effort", "").lower()}


def is_paused() -> bool:
    return read_control()["paused"]


def _say(message: str) -> None:
    try:
        print(message, file=sys.stderr, flush=True)
    except Exception:
        pass


def wait_while_paused(name: str, task: str = "") -> float:
    """Blocks before a call while the panel says pause; returns the seconds waited.

    The first waiting call prints one line on the console naming the control
    file, so a pause left on after the panel was closed never looks like a hang."""
    if not is_paused():
        return 0.0
    started = time.time()
    wait_id = uuid.uuid4().hex[:8]
    with _lock:
        _pause_state["waiting"] += 1
        announce = not _pause_state["announced"]
        _pause_state["announced"] = True
    if announce:
        _say(f"[agent panel] 新的模型调用已暂停（{control_path()} 里 paused=true）。"
             f"在面板或实时工作台点“继续”，或删除这个文件，流水线就接着跑。")
    log_event({"event": "paused", "cli": name, "task": task, "wait": wait_id})
    resumed = False
    try:
        while is_paused():
            time.sleep(PAUSE_POLL_SECONDS)
        resumed = True
    finally:
        waited = time.time() - started
        log_event({"event": "resumed", "cli": name, "task": task, "wait": wait_id, "waited_s": round(waited, 1)})
        with _lock:
            _pause_state["waiting"] -= 1
            last = _pause_state["waiting"] == 0
            if last:
                _pause_state["announced"] = False
        if last and resumed:
            _say(f"[agent panel] 已继续（暂停了 {round(waited)} 秒）。")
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


def read_events(limit_bytes: int = _MAX_ACTIVITY_BYTES) -> Iterator[Dict[str, Any]]:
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


def pid_alive(pid: int) -> bool:
    """Whether a process with this id is still running (True when that cannot be told)."""
    if pid <= 0:
        return True
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)  # type: ignore[attr-defined]
            kernel32.OpenProcess.restype = wintypes.HANDLE
            kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
            kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
            kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
            handle = kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
            if not handle:
                return ctypes.get_last_error() == 5  # access denied: it exists, it is just not ours
            try:
                code = wintypes.DWORD()
                if not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                    return True
                return code.value == 259  # STILL_ACTIVE
            finally:
                kernel32.CloseHandle(handle)
        except Exception:
            return True
    try:
        os.kill(pid, 0)  # signal 0 only checks; never used on Windows, where os.kill terminates
    except ProcessLookupError:
        return False
    except OSError:
        return True
    return True


def summarize(events: Iterator[Dict[str, Any]], since: float = 0.0, stale_after: float = 7200.0,
              alive: Any = pid_alive) -> Dict[str, Any]:
    """Calls (joined start/end), the ones still running, and totals since `since` (epoch seconds).

    A call whose process is gone without an end line (killed, window closed) is
    "lost", as is one older than `stale_after` whose process cannot be checked."""
    calls: Dict[str, Dict[str, Any]] = {}
    order: List[str] = []
    paused: Dict[Any, Dict[str, Any]] = {}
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
            paused[(ev.get("pid"), ev.get("wait"))] = ev
        elif kind == "resumed":
            paused.pop((ev.get("pid"), ev.get("wait")), None)
    now = time.time()
    checked: Dict[int, bool] = {}

    def gone(pid: Any) -> bool:
        try:
            pid = int(pid or 0)
        except (TypeError, ValueError):
            return False
        if pid not in checked:
            checked[pid] = not alive(pid)
        return checked[pid]

    for c in calls.values():
        if c["status"] == "running" and (gone(c.get("pid")) or now - float(c.get("t") or 0) > stale_after):
            c["status"] = "lost"  # the process ended without writing an end line
    waiting = [ev for ev in paused.values() if not gone(ev.get("pid"))]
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
        "paused_waiting": waiting,
    }
