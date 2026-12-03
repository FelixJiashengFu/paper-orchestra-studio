"""The agent panel's local web server (tools/agent_panel.py): state, settings, and its guards."""

import http.client
import json
import os
import re
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)

from tools import agent_panel  # noqa: E402
from utils import agent_control  # noqa: E402


class AgentPanelTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved = os.environ.get("PO_AGENT_STATE_DIR")
        os.environ["PO_AGENT_STATE_DIR"] = self.tmp.name
        log = os.path.join(self.tmp.name, "run.log")
        with open(log, "w", encoding="utf-8") as f:
            f.write("Step 1: outline\nStep 2: literature\n")
        agent_panel.Handler.token = "t0ken-for-tests"
        agent_panel.Handler.log_path = log
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), agent_panel.Handler)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        if self.saved is None:
            os.environ.pop("PO_AGENT_STATE_DIR", None)
        else:
            os.environ["PO_AGENT_STATE_DIR"] = self.saved
        self.tmp.cleanup()

    def req(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        hdrs = {"Host": f"127.0.0.1:{self.port}", **(headers or {})}
        data = json.dumps(body).encode() if body is not None else None
        if data is not None:
            hdrs["Content-Type"] = "application/json"
        conn.request(method, path, body=data, headers=hdrs)
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8")
        conn.close()
        return resp.status, raw

    def test_page_state_and_settings(self):
        status, page = self.req("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn('const TOKEN = "t0ken-for-tests"', page)
        agent_control.log_event({"event": "start", "id": "a1", "cli": "antigravity", "model": "m1", "task": "outline"})
        agent_control.log_event({"event": "end", "id": "a1", "ok": True, "secs": 3.5, "input_tokens": 10,
                                 "output_tokens": 2})
        status, raw = self.req("GET", "/api/state?since=0")
        self.assertEqual(status, 200)
        st = json.loads(raw)
        self.assertEqual(st["totals"]["calls"], 1)
        self.assertIn("antigravity", [a["name"] for a in st["agents"]])
        self.assertIn("Step 2: literature", st["log_tail"])

        status, raw = self.req("POST", "/api/control", {"agent": "antigravity", "model": "gemini-4-neon-high",
                                                        "effort": "high"}, {"X-Panel-Token": "t0ken-for-tests"})
        self.assertEqual(status, 200, raw)
        self.assertEqual(agent_control.agent_override("antigravity"), {"model": "gemini-4-neon-high", "effort": "high"})
        status, raw = self.req("POST", "/api/control", {"paused": True}, {"X-Panel-Token": "t0ken-for-tests"})
        self.assertEqual(status, 200)
        self.assertTrue(agent_control.is_paused())
        # Pausing keeps the model setting.
        self.assertEqual(agent_control.agent_override("antigravity")["model"], "gemini-4-neon-high")

    def test_bad_values_are_refused(self):
        tok = {"X-Panel-Token": "t0ken-for-tests"}
        for body in ({"agent": "antigravity", "effort": "turbo"}, {"agent": "nope"},
                     {"agent": "antigravity", "model": "--dangerously-skip-permissions"},
                     {"agent": "antigravity", "model": "a b"}):
            status, raw = self.req("POST", "/api/control", body, tok)
            self.assertEqual(status, 400, body)
        self.assertEqual(agent_control.read_control(), {})

    def test_guards(self):
        # No token, wrong token, or a page that is not on this machine: refused.
        self.assertEqual(self.req("POST", "/api/control", {"paused": True})[0], 403)
        self.assertEqual(self.req("POST", "/api/control", {"paused": True}, {"X-Panel-Token": "x"})[0], 403)
        self.assertEqual(self.req("GET", "/api/state", headers={"Host": "evil.example:80"})[0], 403)
        self.assertEqual(self.req("POST", "/api/control", {"paused": True},
                                  {"Host": "evil.example", "X-Panel-Token": "t0ken-for-tests"})[0], 403)
        self.assertFalse(agent_control.is_paused())

    def test_model_list_parsing(self):
        text = ("Available models:\n  gemini-4-neon-high      Gemini 4 Neon (high)\n"
                "  gemini-4-neon-low\n* claude-opus-5-5-medium (current)\nModel\n\n")
        self.assertEqual(agent_panel._parse_model_list(text),
                         ["gemini-4-neon-high", "gemini-4-neon-low", "claude-opus-5-5-medium"])

    def test_half_written_control_file_means_no_override(self):
        with open(agent_control.control_path(), "w", encoding="utf-8") as f:
            f.write('{"agents": {"antigravity": {"model": "x"')
        self.assertEqual(agent_control.agent_override("antigravity"), {"model": "", "effort": ""})
        self.assertFalse(agent_control.is_paused())


if __name__ == "__main__":
    unittest.main()
