"""The live workbench's 订阅模型 page (integrations/live-workbench) and the pipeline share two files.

agent-control.mjs (Node) and paper-orchestra/utils/agent_control.py (Python) must agree on
the CLI table, on the control file and on how the activity log is summarised, and the
workbench server's /api/agents endpoints must keep the panel's guards. Needs Node 22+.

    python3 -m unittest discover -s plugins/tests -v
"""

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout  # not the built-in before 3.11
import hmac
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
from socketserver import StreamRequestHandler, ThreadingTCPServer
import subprocess
import sys
import tempfile
from threading import Event, Thread
import time
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
WORKBENCH = ROOT / "integrations" / "live-workbench"
MODULE = WORKBENCH / "agent-control.mjs"
sys.path.insert(0, str(ROOT / "paper-orchestra"))

from utils import agent_cli_utils, agent_control  # noqa: E402

NODE = shutil.which("node")


def node_eval(code: str, env: dict) -> object:
    """Runs an ES module snippet with `m` = agent-control.mjs and returns what it prints as JSON."""
    script = f"import * as m from {json.dumps(MODULE.as_uri())};\n{code}"
    out = subprocess.run([NODE, "--input-type=module", "-e", script], capture_output=True, text=True,
                         encoding="utf-8", env=env, timeout=60)
    if out.returncode != 0:
        raise AssertionError(out.stderr)
    return json.loads(out.stdout)


@unittest.skipUnless(NODE, "Node.js is not installed")
class WorkbenchAgentModuleTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.state = os.path.join(self.tmp.name, "state")
        self.patch = mock.patch.dict(os.environ, {"PO_AGENT_STATE_DIR": self.state,
                                                  "PAPER_ORCHESTRA_BACKEND_DIR": os.path.join(self.tmp.name, "none")})
        self.patch.start()
        self.env = dict(os.environ)

    def tearDown(self):
        self.patch.stop()
        self.tmp.cleanup()

    def test_cli_tables_agree(self):
        js = node_eval("console.log(JSON.stringify(m.AGENTS));", self.env)
        py = [{"name": c.name, "label": c.label, "binaries": list(c.binaries), "aliases": list(c.aliases),
               "efforts": list(c.efforts)} for c in (agent_cli_utils.AGENT_CLIS[n] for n in agent_cli_utils.AUTO_ORDER)]
        self.assertEqual(js, py)
        self.assertEqual(node_eval("console.log(JSON.stringify(m.MODEL_ID_RE.source));", self.env),
                         agent_control.MODEL_ID_RE.pattern)

    def test_control_file_round_trip(self):
        agent_control.write_control({"paused": True, "agents": {"antigravity": {"model": "gemini-4-neon-high",
                                                                               "effort": "low"}}})
        seen = node_eval("console.log(JSON.stringify(await m.readControl(process.env)));", self.env)
        self.assertEqual(seen["agents"], {"antigravity": {"model": "gemini-4-neon-high", "effort": "low"}})
        self.assertTrue(seen["paused"])
        node_eval("await m.applyChange({paused: false, agent: 'codex', model: 'gpt-6.2-sol', effort: 'high'}, "
                  "process.env); console.log('1');", self.env)
        self.assertFalse(agent_control.is_paused())
        self.assertEqual(agent_control.agent_override("codex"), {"model": "gpt-6.2-sol", "effort": "high"})
        self.assertEqual(agent_control.agent_override("antigravity")["model"], "gemini-4-neon-high")
        # Clearing a CLI removes its entry; a bad value is refused without touching the file.
        node_eval("await m.applyChange({agent: 'codex', model: '', effort: ''}, process.env); console.log('1');",
                  self.env)
        self.assertEqual(agent_control.agent_override("codex"), {"model": "", "effort": ""})
        for body in ("{agent: 'codex', model: 'gpt&calc.exe'}", "{agent: 'antigravity', effort: 'ultra'}",
                     "{agent: 'nope'}", "{paused: 'false'}"):
            refused = node_eval(f"try {{ await m.applyChange({body}, process.env); console.log('false'); }} "
                                "catch { console.log('true'); }", self.env)
            self.assertTrue(refused, body)
        # Wrong shapes written by hand mean "no override" on both sides.
        with open(agent_control.control_path(), "w", encoding="utf-8") as f:
            json.dump({"paused": "true", "agents": ["antigravity"]}, f)
        seen = node_eval("console.log(JSON.stringify(await m.readControl(process.env)));", self.env)
        self.assertEqual(seen, {"paused": False, "agents": {}, "updated": ""})
        self.assertEqual(agent_control.read_control(), seen)

    def test_activity_summaries_agree(self):
        now = time.time()
        rows = []
        for i, (task, ok) in enumerate([("outline", True), ("literature_query", True), ("plot_code", False),
                                        ("relevance_screen", True)]):
            rows.append({"t": now - 100 + i * 10, "pid": os.getpid(), "event": "start", "id": f"c{i}",
                         "cli": "antigravity", "model": "m", "effort": "high", "task": task})
            rows.append({"t": now - 95 + i * 10, "pid": os.getpid(), "event": "end", "id": f"c{i}", "ok": ok,
                         "secs": 5.5, "input_tokens": 1000 + i, "output_tokens": 10, "cached_tokens": 900,
                         "error": "" if ok else "quota"})
        rows.append({"t": now - 20, "pid": os.getpid(), "event": "start", "id": "live", "cli": "antigravity",
                     "task": "section_writing"})
        rows.append({"t": now - 15, "pid": os.getpid(), "event": "paused", "wait": "w1"})
        rows.append({"t": now - 15, "pid": os.getpid(), "event": "paused", "wait": "w2"})
        os.makedirs(self.state, exist_ok=True)
        with open(agent_control.activity_path(), "w", encoding="utf-8") as f:
            f.write("\n".join(json.dumps(r) for r in rows) + "\n{half a line")
        py = agent_control.summarize(agent_control.read_events(), since=now - 3600)
        js = node_eval(f"console.log(JSON.stringify(m.summarize(await m.readEvents(process.env), {now - 3600})));",
                       self.env)
        self.assertEqual(js["totals"], py["totals"])
        self.assertEqual(js["by_task"], py["by_task"])
        self.assertEqual([c["id"] for c in js["running"]], [c["id"] for c in py["running"]])
        self.assertEqual([(c["id"], c["status"]) for c in js["recent"]], [(c["id"], c["status"]) for c in py["recent"]])
        self.assertEqual(len(js["paused_waiting"]), len(py["paused_waiting"]))
        self.assertEqual(py["totals"]["errors"], 1)

    def test_log_tail_reads_utf16(self):
        path = os.path.join(self.tmp.name, "run.log")
        with open(path, "wb") as f:
            f.write(b"\xff\xfe" + "".join(f"第 {i} 步 outline\r\n" for i in range(4000)).encode("utf-16-le"))
        text = node_eval(f"console.log(JSON.stringify(await m.tail({json.dumps(path)})));", self.env)
        self.assertIn("第 3999 步 outline", text)
        self.assertNotIn("\x00", text)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@unittest.skipUnless(NODE, "Node.js is not installed")
class WorkbenchServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "studio").mkdir()
        (root / "backend").mkdir()
        (root / "backend" / ".env").write_text(
            "PO_HOST_AGENT=agy\nANTIGRAVITY_DEFAULT_MODEL=\"gemini-4-neon-xhigh\"\n"
            "DEEPSEEK_API_KEY=sk-test-never-shown\n", encoding="utf-8")
        self.state = str(root / "state")
        self.port = free_port()
        env = dict(os.environ, PAPER_ORCHESTRA_STUDIO_DATA_DIR=str(root / "studio"), PO_AGENT_STATE_DIR=self.state,
                   PAPER_ORCHESTRA_BACKEND_DIR=str(root / "backend"), PAPER_ORCHESTRA_PANEL_PORT=str(self.port))
        env.pop("PO_HOST_AGENT", None)
        env.pop("ANTIGRAVITY_DEFAULT_MODEL", None)
        self.env = env
        self.proc = subprocess.Popen([NODE, str(WORKBENCH / "server.mjs")], cwd=str(WORKBENCH), env=self.env,
                                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")
        line = self.proc.stdout.readline()
        self.assertIn("#key=", line)
        self.key = line.strip().rsplit("#key=", 1)[1]
        self.patch = mock.patch.dict(os.environ, {"PO_AGENT_STATE_DIR": self.state})
        self.patch.start()

    def tearDown(self):
        self.patch.stop()
        self.proc.terminate()
        try:
            self.proc.wait(10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.proc.stdout.close()
        self.tmp.cleanup()

    def req(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        hdrs = dict(headers or {})
        data = json.dumps(body).encode() if body is not None else None
        if data is not None:
            hdrs["Content-Type"] = "application/json"
        conn.request(method, path, body=data, headers=hdrs)
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8")
        cookie = resp.getheader("Set-Cookie") or ""
        conn.close()
        return resp.status, raw, cookie

    def test_agents_endpoints_and_guards(self):
        self.assertEqual(self.req("GET", "/api/agents")[0], 401)
        status, _, cookie = self.req("POST", "/api/pair", {"token": self.key})
        self.assertEqual(status, 200)
        jar = {"Cookie": cookie.split(";", 1)[0]}
        status, raw, _ = self.req("GET", "/api/agents?since=0", headers=jar)
        self.assertEqual(status, 200, raw)
        state = json.loads(raw)
        self.assertEqual(state["host_agent"], "antigravity")
        agy = next(a for a in state["agents"] if a["name"] == "antigravity")
        self.assertEqual(agy["env_model"], "gemini-4-neon-xhigh")
        self.assertNotIn("sk-test-never-shown", raw)  # only the few non-secret .env settings are read

        change = {"agent": "antigravity", "model": "gemini-4-neon-high", "effort": "low"}
        # A write needs the cookie, the header token and this page's origin.
        self.assertEqual(self.req("POST", "/api/agents/control", change, jar)[0], 401)
        self.assertEqual(self.req("POST", "/api/agents/control", change,
                                  {**jar, "X-Panel-Token": self.key, "Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.req("POST", "/api/agents/control", {**change, "model": "x&calc.exe"},
                                  {**jar, "X-Panel-Token": self.key})[0], 400)
        self.assertFalse(os.path.exists(agent_control.control_path()))
        status, raw, _ = self.req("POST", "/api/agents/control", change, {**jar, "X-Panel-Token": self.key})
        self.assertEqual(status, 200, raw)
        self.assertEqual(agent_control.agent_override("antigravity"), {"model": "gemini-4-neon-high", "effort": "low"})
        status, raw, _ = self.req("POST", "/api/agents/control", {"paused": True}, {**jar, "X-Panel-Token": self.key})
        self.assertEqual(status, 200, raw)
        self.assertTrue(agent_control.is_paused())
        self.assertEqual(agent_control.agent_override("antigravity")["model"], "gemini-4-neon-high")
        self.assertEqual(self.req("GET", "/api/agents/models?agent=nope", headers=jar)[0], 400)

    def test_duplicate_panel_verifies_running_instance(self):
        nonce = "a" * 48
        status, proof, _ = self.req("GET", f"/api/instance?nonce={nonce}")
        self.assertEqual(status, 200)
        self.assertEqual(proof, hmac.digest(self.key.encode(), f"PaperOrchestra panel instance v1:{nonce}".encode(),
                                            "sha256").hex())
        self.assertEqual(self.req("GET", "/api/instance?nonce=wrong")[0], 400)
        duplicate = subprocess.run([NODE, str(WORKBENCH / "server.mjs")], cwd=str(WORKBENCH), env=self.env,
                                   capture_output=True, text=True, encoding="utf-8", timeout=10)
        self.assertEqual(duplicate.returncode, 0, duplicate.stderr)
        self.assertIn("control panel is already running", duplicate.stdout)

    def test_overlapping_snapshot_requests_share_the_fresh_bridge_result(self):
        status, _, cookie = self.req("POST", "/api/pair", {"token": self.key})
        self.assertEqual(status, 200)
        jar = {"Cookie": cookie.split(";", 1)[0]}
        self.assertEqual(self.req("GET", "/api/run-details?runId=unknown")[0], 401)
        self.assertEqual(self.req("GET", "/api/run-details?runId=unknown", headers=jar)[0], 404)
        self.assertFalse(json.loads(self.req("GET", "/api/snapshot", headers=jar)[1])["status"]["connected"])

        ping_received = Event()
        release_ping = Event()

        class StudioBridge(StreamRequestHandler):
            def handle(self):
                method = json.loads(self.rfile.readline())["method"]
                replies = {
                    "ping": {"connected": True},
                    "submit": {"jobId": "job-1"},
                    "job": {"state": "succeeded", "result": []},
                    "list_jobs": [],
                }
                if method == "ping":
                    ping_received.set()
                    release_ping.wait(5)
                self.wfile.write((json.dumps({"result": replies[method]}) + "\n").encode())

        with ThreadingTCPServer(("127.0.0.1", 0), StudioBridge) as bridge:
            thread = Thread(target=bridge.serve_forever, daemon=True)
            thread.start()
            try:
                endpoint = Path(self.env["PAPER_ORCHESTRA_STUDIO_DATA_DIR"]) / "codex-bridge.json"
                endpoint.write_text(json.dumps({"version": 1, "port": bridge.server_address[1], "token": "a" * 64}),
                                    encoding="utf-8")
                endpoint.chmod(0o600)
                with ThreadPoolExecutor(max_workers=2) as pool:
                    first = pool.submit(self.req, "GET", "/api/snapshot", headers=jar)
                    try:
                        self.assertTrue(ping_received.wait(5))
                        second = pool.submit(self.req, "GET", "/api/snapshot", headers=jar)
                        with self.assertRaises(FutureTimeout):
                            second.result(timeout=0.15)
                    finally:
                        release_ping.set()
                    snapshots = [json.loads(request.result(timeout=5)[1]) for request in (first, second)]
                    self.assertEqual(snapshots[0], snapshots[1])
                    self.assertTrue(snapshots[0]["status"]["connected"])
            finally:
                bridge.shutdown()
                thread.join()

    def test_studio_is_polled_only_while_a_page_is_open(self):
        jar = {"Cookie": self.req("POST", "/api/pair", {"token": self.key})[2].split(";", 1)[0]}
        pings = []

        class StudioBridge(StreamRequestHandler):
            def handle(self):
                method = json.loads(self.rfile.readline())["method"]
                pings.append(method)
                replies = {"ping": {"connected": True}, "submit": {"jobId": "job-1"}, "list_jobs": [],
                           "job": {"state": "succeeded", "result": []}}
                self.wfile.write((json.dumps({"result": replies[method]}) + "\n").encode())

        with ThreadingTCPServer(("127.0.0.1", 0), StudioBridge) as bridge:
            thread = Thread(target=bridge.serve_forever, daemon=True)
            thread.start()
            try:
                endpoint = Path(self.env["PAPER_ORCHESTRA_STUDIO_DATA_DIR"]) / "codex-bridge.json"
                endpoint.write_text(json.dumps({"version": 1, "port": bridge.server_address[1], "token": "a" * 64}),
                                    encoding="utf-8")
                endpoint.chmod(0o600)
                time.sleep(4.5)  # one polling interval
                self.assertEqual(pings, [])
                conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
                conn.request("GET", "/api/events", headers=jar)
                events = conn.getresponse()
                deadline = time.monotonic() + 3  # a page that opens gets fresh data at once, not after an interval
                while time.monotonic() < deadline:
                    line = events.fp.readline().decode("utf-8")
                    if line.startswith("data:") and json.loads(line[5:])["status"]["connected"]:
                        break
                else:
                    self.fail("the page did not get a fresh snapshot")
                conn.close()
            finally:
                bridge.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
