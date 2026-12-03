#!/usr/bin/env python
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

"""
Agent panel: switch the subscription-mode model at any time and watch every call.

    python tools/agent_panel.py                      # opens http://127.0.0.1:8765 in the browser
    python tools/agent_panel.py --log out/run.log    # also shows the tail of a run's console log
    python tools/agent_panel.py --port 0 --no-browser

What it does
  * Lists the agent CLIs installed here (agy, claude, codex, ...) and, where the
    CLI can list them (`agy models`), its models.
  * Model, reasoning effort and a pause switch are written to
    ~/.paper-orchestra/agent_control.json (PO_AGENT_STATE_DIR moves it). A
    running pipeline reads that file before every model call, so a change
    applies to the next call of a run that is already going; calls already in
    flight finish as they started.
  * Shows each call as it starts and ends (step, model, effort, time, tokens,
    errors) from ~/.paper-orchestra/agent_activity.jsonl, with totals per step.

Safety
  It listens on 127.0.0.1 only (the port exclusively, also on Windows), answers
  only requests addressed to localhost, and answers its API (reads included)
  only with the random token embedded in the page it served, so another web
  page or machine cannot drive it. Model ids are single plain words, so nothing
  typed here can reach a shell. It stores settings
  and call metadata only: no prompt, no answer, no credential. It never talks
  to a vendor itself; listing models runs the CLI's own `models` command.
"""

from __future__ import annotations

import argparse
import hmac
import json
import os
import secrets
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from utils import agent_control  # noqa: E402
from utils.agent_cli_utils import AGENT_CLIS, AUTO_ORDER, _opt, env_prefix, find_cli  # noqa: E402

try:  # loads paper-orchestra/.env, so PO_HOST_AGENT there is seen too
    from utils.providers import host_agent  # noqa: E402
except Exception:  # pragma: no cover - the panel still works without the full backend
    def host_agent() -> str:
        return os.getenv("PO_HOST_AGENT", "").strip()

# CLIs that can print their model list without a model call.
MODEL_LIST_ARGS: Dict[str, List[str]] = {"antigravity": ["models"]}
# Names the CLI accepts when it has no list command (shown as suggestions only).
MODEL_HINTS: Dict[str, List[str]] = {
    "claude-code": ["opus", "sonnet", "haiku"],
}
_models_cache: Dict[str, Dict[str, Any]] = {}
_models_lock = threading.Lock()
_models_running: Dict[str, threading.Lock] = {}  # one `models` command per CLI at a time


def _parse_model_list(text: str) -> List[str]:
    """Model ids from a CLI's model listing: the first token of each line that looks like one."""
    out: List[str] = []
    for line in text.splitlines():
        words = line.strip().lstrip("*•->|").split()
        token = words[0].strip(",;|") if words else ""
        if not token or token.endswith(":") or token.lower() in ("model", "models", "id", "name", "available"):
            continue
        if all(ch.isalnum() or ch in "-._/" for ch in token) and any(ch.isalpha() for ch in token) \
                and any(ch in "-._" for ch in token) and token not in out:
            out.append(token)
    return out


def list_models(name: str, refresh: bool = False) -> Dict[str, Any]:
    """{"models": [...], "listed": bool, "error": str} for one CLI; cached for the panel's life.
    Requests that arrive while the list is being read share that one run."""
    with _models_lock:
        if not refresh and name in _models_cache:
            return _models_cache[name]
        running = _models_running.setdefault(name, threading.Lock())
    if not running.acquire(blocking=False):
        with running:  # another request is reading it: wait for that result
            pass
        with _models_lock:
            if name in _models_cache:
                return _models_cache[name]
        running.acquire()
    try:
        return _read_models(name)
    finally:
        running.release()


def _read_models(name: str) -> Dict[str, Any]:
    result: Dict[str, Any] = {"models": list(MODEL_HINTS.get(name, [])), "listed": False, "error": ""}
    args = MODEL_LIST_ARGS.get(name)
    path = find_cli(name)
    if args and path:
        try:
            proc = subprocess.run([path, *args], capture_output=True, text=True, encoding="utf-8",
                                  errors="replace", timeout=60, stdin=subprocess.DEVNULL)
            models = _parse_model_list(proc.stdout)
            if proc.returncode == 0 and models:
                result = {"models": models, "listed": True, "error": ""}
            else:
                result["error"] = (proc.stderr or proc.stdout or "").strip()[-300:] or "no models listed"
        except (OSError, subprocess.TimeoutExpired) as e:
            result["error"] = str(e)[:300]
    with _models_lock:
        _models_cache[name] = result
    return result


def _log_encoding(head: bytes) -> str:
    """utf-16-le / utf-16-be / utf-8 for a log file, from its BOM or its NUL bytes.
    Windows PowerShell 5.1 writes `>` and Tee-Object output as UTF-16LE."""
    if head.startswith(b"\xff\xfe"):
        return "utf-16-le"
    if head.startswith(b"\xfe\xff"):
        return "utf-16-be"
    if len(head) >= 8 and head[1::2].count(0) > len(head) // 4:
        return "utf-16-le"
    if len(head) >= 8 and head[0::2].count(0) > len(head) // 4:
        return "utf-16-be"
    return "utf-8"


def _tail(path: str, max_bytes: int = 24_000) -> str:
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            encoding = _log_encoding(f.read(512))
            start = max(0, size - max_bytes)
            if encoding != "utf-8":
                start -= start % 2  # whole UTF-16 code units
            f.seek(start)
            text = f.read().decode(encoding, errors="replace").lstrip("\ufeff")
    except OSError:
        return ""
    if start > 0:
        text = text.split("\n", 1)[-1]  # drop the partial first line
    return text


def state(since: float, log_path: str) -> Dict[str, Any]:
    control = agent_control.read_control()
    agents = []
    for name in AUTO_ORDER:
        cli = AGENT_CLIS[name]
        path = find_cli(name)
        agents.append({
            "name": name, "label": cli.label, "installed": bool(path), "binary": cli.binaries[0],
            "efforts": list(cli.efforts), "plan": cli.plan,
            "override": agent_control.agent_override(name),
            # What a call uses when the panel sets nothing (.env / environment).
            "env_model": os.getenv(f"{env_prefix(name)}_DEFAULT_MODEL", "").strip(),
            "env_effort": _opt(name, "REASONING_EFFORT").lower(),
        })
    summary = agent_control.summarize(agent_control.read_events(), since=since)
    if not control["paused"]:
        summary["paused_waiting"] = []  # a wait whose process died before 继续 is over too
    return {
        "now": time.time(),
        "host_agent": host_agent(),
        "paused": control["paused"],
        "control_updated": control["updated"],
        "agents": agents,
        "control_path": agent_control.control_path(),
        "activity_path": agent_control.activity_path(),
        "log_path": log_path,
        "log_tail": _tail(log_path) if log_path else "",
        **summary,
    }


def apply_change(body: Dict[str, Any]) -> Dict[str, Any]:
    """Validates one change ({paused} and/or {agent, model, effort}) and writes it under the control lock."""
    if "paused" in body and not isinstance(body["paused"], bool):
        raise ValueError("paused must be true or false")
    name = str(body.get("agent") or "")
    entry: Optional[Dict[str, str]] = None
    if name:
        if name not in AGENT_CLIS:
            raise ValueError(f"unknown agent {name!r}")
        cli = AGENT_CLIS[name]
        model = str(body.get("model") or "").strip()
        effort = str(body.get("effort") or "").strip().lower()
        if effort and effort not in cli.efforts:
            raise ValueError(f"{cli.label} does not take effort {effort!r} (takes: {', '.join(cli.efforts) or 'none'})")
        if model and not agent_control.MODEL_ID_RE.match(model):
            raise ValueError("a model id is one word of letters, digits and . _ : / @ + - (at most 120)")
        entry = {"model": model, "effort": effort}

    def change(data: Dict[str, Any]) -> None:
        if "paused" in body:
            data["paused"] = body["paused"]
        if entry is not None:
            if any(entry.values()):
                data["agents"][name] = entry
            else:
                data["agents"].pop(name, None)

    return agent_control.update_control(change)


class Handler(BaseHTTPRequestHandler):
    server_version = "PaperOrchestraAgentPanel/1"
    token = ""
    log_path = ""
    started = 0.0

    def log_message(self, fmt: str, *args: Any) -> None:  # keep the console for the run, not for polling
        pass

    def _local_host(self) -> bool:
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
        return host in ("127.0.0.1", "localhost", "::1")

    def _send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code: int, data: Any) -> None:
        self._send(code, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self) -> None:  # noqa: N802
        if not self._local_host():
            return self._json(403, {"error": "local requests only"})
        path, _, query = self.path.partition("?")
        params = dict(p.split("=", 1) for p in query.split("&") if "=" in p)
        if path in ("/", "/index.html"):
            page = PAGE.replace("__TOKEN__", self.token)
            return self._send(200, page.encode("utf-8"), "text/html; charset=utf-8")
        if not hmac.compare_digest(self.headers.get("X-Panel-Token", ""), self.token):
            return self._json(403, {"error": "bad token: reload the panel page"})
        if path == "/api/state":
            try:
                since = float(params.get("since") or 0)
            except ValueError:
                since = 0.0
            return self._json(200, state(since, self.log_path))
        if path == "/api/models":
            name = params.get("agent", "")
            if name not in AGENT_CLIS:
                return self._json(400, {"error": "unknown agent"})
            return self._json(200, list_models(name, refresh=params.get("refresh") == "1"))
        return self._json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if not self._local_host():
            return self._json(403, {"error": "local requests only"})
        if not hmac.compare_digest(self.headers.get("X-Panel-Token", ""), self.token):
            return self._json(403, {"error": "bad token: reload the panel page"})
        if self.path != "/api/control":
            return self._json(404, {"error": "not found"})
        try:
            length = min(int(self.headers.get("Content-Length") or 0), 64_000)
            body = json.loads(self.rfile.read(length) or b"{}")
            return self._json(200, {"ok": True, "control": apply_change(body if isinstance(body, dict) else {})})
        except (ValueError, OSError) as e:
            return self._json(400, {"ok": False, "error": str(e)})


class PanelServer(ThreadingHTTPServer):
    """Binds its port exclusively: with SO_REUSEADDR (http.server's default) Windows would let a
    second panel share a busy port instead of moving to a free one."""

    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self) -> None:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Subscription-mode agent panel (model switch and live call view).")
    ap.add_argument("--port", type=int, default=8765, help="port on 127.0.0.1 (0 = any free port)")
    ap.add_argument("--log", default="", help="a run's console log to show (e.g. out/run.log)")
    ap.add_argument("--no-browser", action="store_true", help="do not open the browser")
    args = ap.parse_args(argv)

    Handler.token = secrets.token_urlsafe(24)
    Handler.log_path = os.path.abspath(args.log) if args.log else ""
    Handler.started = time.time()
    try:
        server = PanelServer(("127.0.0.1", args.port), Handler)
    except OSError:
        server = PanelServer(("127.0.0.1", 0), Handler)  # the port is taken: any free one
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"Agent panel: {url}  (Ctrl+C to stop)")
    print(f"  settings: {agent_control.control_path()}")
    print(f"  activity: {agent_control.activity_path()}")
    if not args.no_browser:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


PAGE = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>订阅模型面板</title>
<style>
:root{--ink:#2b4a70;--ink2:#3d6496;--paper:#f6f3ec;--card:#fffdf8;--line:#e3ddd0;--text:#1f2630;--mute:#6b7380;
--ok:#2f7d55;--warn:#a86a12;--err:#b23a3a;--run:#2b6cb0;--chip:#ece6d8;--on-ink:#ffffff}
@media (prefers-color-scheme:dark){:root{--ink:#8fb3e0;--ink2:#a9c6ea;--paper:#15181d;--card:#1d2128;--line:#2e343e;
--text:#e6e9ee;--mute:#9aa3b0;--ok:#5cc08a;--warn:#e0a548;--err:#ee7b7b;--run:#78aef0;--chip:#262b33;--on-ink:#10151c}}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--text);font:14px/1.5 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
header{max-width:100%;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)}
h1{font-size:18px;margin:0;color:var(--ink)}
.sub{color:var(--mute);font-size:12.5px;overflow-wrap:anywhere}
main{max-width:1200px;margin:0 auto;padding:16px;min-width:0;display:grid;gap:16px;grid-template-columns:minmax(0,380px) minmax(0,1fr)}
@media (max-width:900px){main{grid-template-columns:minmax(0,1fr)}}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.card h2{font-size:14px;margin:0 0 10px;color:var(--ink)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
label{font-size:12.5px;color:var(--mute);display:block;margin:8px 0 4px}
select,input{width:100%;padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--text);font:inherit}
button{padding:7px 14px;border-radius:8px;border:1px solid var(--ink);background:var(--ink);color:var(--on-ink);font:inherit;cursor:pointer}
button.ghost{background:transparent;color:var(--ink)}
button.warn{background:var(--warn);border-color:var(--warn)}
button:disabled{opacity:.5;cursor:default}
.pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:var(--chip);font-size:12.5px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--mute)}
.dot.run{background:var(--run);animation:pulse 1.2s infinite}.dot.ok{background:var(--ok)}.dot.err{background:var(--err)}.dot.pause{background:var(--warn)}
@keyframes pulse{50%{opacity:.35}}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
@media (max-width:520px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
.stat{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:8px 10px}
.stat b{display:block;font-size:20px;color:var(--ink);font-variant-numeric:tabular-nums}
.stat span{font-size:12px;color:var(--mute)}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
th{color:var(--mute);font-weight:500;font-size:12px}
.num{text-align:right;font-variant-numeric:tabular-nums}
.scroll{overflow-x:auto}
.err{color:var(--err);white-space:normal;font-size:12px}
.agent{border-top:1px solid var(--line);padding-top:10px;margin-top:10px}
.agent:first-of-type{border-top:0;margin-top:0;padding-top:0}
.agent .name{font-weight:600}
.muted{color:var(--mute)}
pre{margin:0;max-height:320px;overflow:auto;background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:10px;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--on-ink);padding:8px 14px;border-radius:8px;opacity:0;transition:opacity .2s;pointer-events:none}
.toast.show{opacity:1}
.running{display:grid;gap:8px}
.runitem{display:flex;justify-content:space-between;gap:8px;background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:8px 10px}
</style>
</head>
<body>
<header>
  <div>
    <h1>订阅模型面板</h1>
    <div class="sub" id="where">正在连接…</div>
  </div>
  <div class="row">
    <span class="pill" id="status"><span class="dot"></span>空闲</span>
    <button id="pause" class="warn">暂停新调用</button>
  </div>
</header>
<main>
  <section style="min-width:0">
    <div class="card">
      <h2>模型与推理强度</h2>
      <div class="sub">改动从运行中流水线的<b>下一次</b>调用开始生效；正在进行的调用按原设置跑完。</div>
      <div id="agents" style="margin-top:12px"></div>
    </div>
  </section>
  <section style="display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0">
    <div class="card">
      <div class="row" style="justify-content:space-between">
        <h2 style="margin:0">工作情况</h2>
        <select id="since" style="width:auto">
          <option value="3600">最近 1 小时</option>
          <option value="21600" selected>最近 6 小时</option>
          <option value="86400">最近 24 小时</option>
          <option value="0">全部</option>
        </select>
      </div>
      <div class="stats" style="margin-top:10px">
        <div class="stat"><b id="s-calls">0</b><span>已完成调用</span></div>
        <div class="stat"><b id="s-run">0</b><span>正在进行</span></div>
        <div class="stat"><b id="s-in">0</b><span>输入 token</span></div>
        <div class="stat"><b id="s-out">0</b><span>输出 token</span></div>
        <div class="stat"><b id="s-time">0</b><span>模型耗时</span></div>
        <div class="stat"><b id="s-err">0</b><span>出错</span></div>
      </div>
      <div class="running" id="running" style="margin-top:12px"></div>
    </div>
    <div class="card"><h2>按步骤统计</h2><div class="scroll"><table id="bytask"></table></div></div>
    <div class="card"><h2>最近调用</h2><div class="scroll"><table id="recent"></table></div></div>
    <div class="card" id="logcard" hidden><h2>运行日志</h2><div class="sub" id="logpath"></div><pre id="log"></pre></div>
  </section>
</main>
<div class="toast" id="toast"></div>
<script>
const TOKEN = "__TOKEN__";
const STEP = {outline:"大纲",literature_query:"文献检索词",relevance_screen:"文献筛选",literature_write:"文献综述",
  section_writing:"正文写作",peer_review:"模拟评审",content_refinement:"内容润色",format_review:"版式检查",format_fix:"版式修正",
  plot_plan:"绘图规划",plot_code:"绘图代码",plot_critic:"图表评审",plot_style:"图表风格",plot_retrieval:"参考图检索",
  plot_caption:"图注",diagram_code:"示意图代码",image:"图像"};
const EFF = {none:"无",minimal:"最低",low:"低",medium:"中",high:"高",xhigh:"很高",max:"最高",ultra:"极高"};
const $ = id => document.getElementById(id);
const fmt = n => (n||0).toLocaleString("zh-CN");
const step = t => t ? (STEP[t] ? `${STEP[t]} <span class="muted">${t}</span>` : t) : '<span class="muted">未标注</span>';
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const dur = v => { const s = Math.max(0, Number(v) || 0), w = Math.round(s);  // 119.6 s is 2 分 0 秒, never 1 分 60 秒
  return Math.round(s * 10) >= 600 ? `${Math.floor(w/60)} 分 ${w%60} 秒` : `${s.toFixed(1)} 秒`; };
let last = null, models = {}, built = false, editing = new Set();

function toast(msg){ const t=$("toast"); t.textContent=msg; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),2200); }

async function post(body){
  const r = await fetch("/api/control",{method:"POST",headers:{"Content-Type":"application/json","X-Panel-Token":TOKEN},body:JSON.stringify(body)});
  const j = await r.json(); if(!j.ok) throw new Error(j.error||"保存失败"); return j;
}
const get = url => fetch(url,{headers:{"X-Panel-Token":TOKEN}}).then(r=>r.json());

async function loadModels(name, refresh){
  try{ models[name]=await get(`/api/models?agent=${encodeURIComponent(name)}${refresh?"&refresh=1":""}`); }
  catch(e){ models[name]={models:[],listed:false,error:String(e)}; }
  fillModels(name);
}

function fillModels(name, keep=true){
  const sel = $(`m-${name}`); if(!sel) return;
  const a = (last?.agents||[]).find(x=>x.name===name); const cur = a?.override?.model || "";
  // An unsaved choice survives a model-list reload; otherwise the saved one is shown.
  const want = keep && editing.has(name) && sel.options.length ? sel.value : cur;
  const list = models[name]?.models || [];
  const dflt = a?.env_model ? `跟随默认（.env：${esc(a.env_model)}）` : "跟随命令行自己的默认";
  const opts = [`<option value="">${dflt}</option>`].concat(list.map(m=>`<option value="${esc(m)}">${esc(m)}</option>`));
  if(cur && !list.includes(cur)) opts.push(`<option value="${esc(cur)}">${esc(cur)}（自定义）</option>`);
  opts.push('<option value="__custom">自定义…</option>');
  sel.innerHTML = opts.join(""); sel.value = want; if(sel.value!==want) sel.value = cur;
  $(`c-${name}`).hidden = sel.value!=="__custom";
  const note = $(`n-${name}`);
  if(note) note.textContent = models[name]?.listed ? `共 ${list.length} 个模型，来自 ${a?.binary} 自己的列表` :
    (models[name]?.error ? `无法列出模型：${models[name].error}` : "这个命令行没有列模型的命令，可选“自定义…”输入模型名");
}

function buildAgents(s){
  const box = $("agents");
  // The agent the run uses first, then the other installed ones.
  const installed = s.agents.filter(a=>a.installed).sort((a,b)=>(b.name===s.host_agent)-(a.name===s.host_agent));
  if(!installed.length){ box.innerHTML = '<p class="muted">这台电脑上没有找到任何订阅命令行（agy、claude、codex、qodercli、codebuddy、muse）。</p>'; return; }
  box.innerHTML = installed.map(a=>`
    <div class="agent" data-name="${a.name}">
      <div class="row" style="justify-content:space-between">
        <span class="name">${esc(a.label)} <span class="muted">${esc(a.binary)}</span></span>
        ${s.host_agent===a.name?'<span class="pill"><span class="dot ok"></span>当前使用</span>':''}
      </div>
      <label for="m-${a.name}">模型</label>
      <div class="row"><select id="m-${a.name}" style="flex:1"></select>
        <button class="ghost" title="重新读取模型列表" data-refresh="${a.name}">↻</button></div>
      <input id="c-${a.name}" placeholder="输入模型名，例如 gemini-4-neon-high" hidden style="margin-top:6px">
      <div class="sub" id="n-${a.name}"></div>
      ${a.efforts.length?`<label for="e-${a.name}">推理强度</label><select id="e-${a.name}"><option value="">${a.env_effort?`跟随默认（.env：${EFF[a.env_effort]||a.env_effort}）`:"跟随默认"}</option>${a.efforts.map(e=>`<option value="${e}">${EFF[e]||e}（${e}）</option>`).join("")}</select>`:''}
      <div class="row" style="margin-top:10px"><button data-apply="${a.name}">应用</button><button class="ghost" data-reset="${a.name}">恢复默认</button></div>
    </div>`).join("");
  installed.forEach(a=>{
    const e=$(`e-${a.name}`); if(e) e.value=a.override.effort||"";
    $(`m-${a.name}`).addEventListener("change", ev=>{ $(`c-${a.name}`).hidden = ev.target.value!=="__custom"; });
    box.querySelector(`[data-name="${a.name}"]`).addEventListener("focusin",()=>editing.add(a.name));
    loadModels(a.name,false);
  });
  box.querySelectorAll("[data-refresh]").forEach(b=>b.onclick=()=>{ toast("正在读取模型列表…"); loadModels(b.dataset.refresh,true); });
  box.querySelectorAll("[data-apply]").forEach(b=>b.onclick=async()=>{
    const n=b.dataset.apply; let m=$(`m-${n}`).value; if(m==="__custom") m=$(`c-${n}`).value.trim();
    const e=$(`e-${n}`)?.value||"";
    try{ await post({agent:n,model:m,effort:e}); editing.delete(n); toast(`已保存：${m||"默认模型"}${e?" · "+(EFF[e]||e):""}，下一次调用生效`); await refresh(); fillModels(n,false); }
    catch(err){ toast(err.message); }
  });
  box.querySelectorAll("[data-reset]").forEach(b=>b.onclick=async()=>{
    // Only this CLI's controls change; unsaved edits in the other cards stay.
    const n=b.dataset.reset; try{ await post({agent:n,model:"",effort:""}); editing.delete(n); toast("已恢复默认"); await refresh();
      const e=$(`e-${n}`); if(e) e.value=""; fillModels(n,false); }catch(err){ toast(err.message); }
  });
  built = true;
}

function render(s){
  last = s;
  $("where").textContent = s.host_agent ? `订阅模式：${s.host_agent} · 设置保存在 ${s.control_path}` :
    `后端 .env 里还没打开订阅模式（PO_HOST_AGENT），这里的设置要打开后才会用到 · ${s.control_path}`;
  if(!built) buildAgents(s);
  const run = s.running.length, st=$("status");
  st.innerHTML = s.paused ? '<span class="dot pause"></span>已暂停新调用' : run ? `<span class="dot run"></span>${run} 个调用进行中` : '<span class="dot"></span>空闲';
  $("pause").textContent = s.paused ? "继续" : "暂停新调用";
  $("pause").className = s.paused ? "" : "warn";
  const t = s.totals;
  $("s-calls").textContent=fmt(t.calls); $("s-run").textContent=run; $("s-in").textContent=fmt(t.input_tokens);
  $("s-out").textContent=fmt(t.output_tokens); $("s-time").textContent=dur(t.seconds); $("s-err").textContent=t.errors;
  $("running").innerHTML = s.running.map(c=>`<div class="runitem"><span><span class="dot run" style="display:inline-block"></span> ${step(c.task)} · ${esc(c.model||"默认模型")}${c.effort?" · "+esc(EFF[c.effort]||c.effort):""}</span><span class="muted">${dur(s.now-c.t)}</span></div>`).join("")
    + (s.paused && s.paused_waiting.length ? `<div class="runitem"><span><span class="dot pause" style="display:inline-block"></span> ${s.paused_waiting.length} 个调用在等你点“继续”</span></div>` : "");
  const tasks = Object.entries(s.by_task).sort((a,b)=>b[1].seconds-a[1].seconds);
  $("bytask").innerHTML = '<tr><th>步骤</th><th class="num">调用</th><th class="num">耗时</th><th class="num">输入</th><th class="num">输出</th></tr>' +
    (tasks.length ? tasks.map(([k,v])=>`<tr><td>${step(k==="?"?"":k)}</td><td class="num">${v.calls}</td><td class="num">${dur(v.seconds)}</td><td class="num">${fmt(v.input_tokens)}</td><td class="num">${fmt(v.output_tokens)}</td></tr>`).join("")
     : '<tr><td colspan="5" class="muted">还没有调用记录。流水线开始后这里会实时出现。</td></tr>');
  $("recent").innerHTML = '<tr><th>时间</th><th>步骤</th><th>模型</th><th>强度</th><th class="num">耗时</th><th class="num">输入</th><th class="num">输出</th><th>状态</th></tr>' +
    s.recent.map(c=>`<tr><td>${new Date(c.t*1000).toLocaleTimeString("zh-CN",{hour12:false})}</td><td>${step(c.task)}</td><td>${esc(c.model||"默认")}</td><td>${esc(EFF[c.effort]||c.effort||"")}</td>
      <td class="num">${c.status==="running"?dur(s.now-c.t)+"…":dur(c.secs)}</td><td class="num">${c.status==="running"?"—":fmt(c.input_tokens)}</td><td class="num">${c.status==="running"?"—":fmt(c.output_tokens)}</td>
      <td>${c.status==="ok"?'<span class="dot ok" style="display:inline-block"></span> 完成':c.status==="running"?'<span class="dot run" style="display:inline-block"></span> 进行中':c.status==="lost"?'<span class="muted">未结束</span>':`<span class="dot err" style="display:inline-block"></span> <span class="err">${esc(c.error)}</span>`}</td></tr>`).join("");
  if(s.log_path){ $("logcard").hidden=false; $("logpath").textContent=s.log_path; const pre=$("log"); const atEnd=pre.scrollTop+pre.clientHeight>=pre.scrollHeight-20; pre.textContent=s.log_tail||"（日志还是空的）"; if(atEnd) pre.scrollTop=pre.scrollHeight; }
}

async function refresh(rebuild){
  const win = +$("since").value; const since = win ? Date.now()/1000 - win : 0;
  try{ const s = await get(`/api/state?since=${since}`); if(s.error) throw new Error(s.error); if(rebuild){ built=false; } render(s); }
  catch(e){ $("where").textContent = "面板服务已停止：重新运行 python tools/agent_panel.py"; }
}
$("pause").onclick = async()=>{ const want = !last?.paused; try{ await post({paused: want}); toast(want?"已暂停：正在进行的调用会跑完，新的调用等你点“继续”":"已继续"); refresh(); }catch(e){ toast(e.message); } };
$("since").onchange = ()=>refresh();
refresh(); setInterval(refresh, 2000);
</script>
</body>
</html>
"""


if __name__ == "__main__":
    sys.exit(main())
