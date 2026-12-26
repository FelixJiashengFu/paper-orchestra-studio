"""The stdio server under load: slow tools, cancellation, a host that goes away, and settings that change.

Every server here runs against a disposable backend, database and home directory.

    python3 -m unittest discover -s plugins/tests -v
"""

import json
import os
from pathlib import Path
import queue
import signal
import subprocess
import sys
import threading
import time
import unittest
from unittest import mock

from support import TempDir
from test_hardening_and_doc_parity import SERVER, load_server

# Stands in for tools/check_providers.py: starts a child of its own, as an SOP does with an agent CLI.
SLOW_TOOL = """
import json, os, subprocess, sys, time
child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(120)"])
with open(os.environ["PO_TEST_CHILD"] + ".tmp", "w") as f:
    f.write(str(child.pid))
os.replace(os.environ["PO_TEST_CHILD"] + ".tmp", os.environ["PO_TEST_CHILD"])
time.sleep(60)
print(json.dumps({"ok": True}))
"""
# A host as a process of its own, so that it can be killed: it owns the server's pipes.
HOST = """
import json, subprocess, sys, time
server = subprocess.Popen(sys.argv[1:], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
server.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                               "params": {"name": "po_check_providers", "arguments": {}}}) + "\\n")
server.stdin.flush()
print(server.pid, flush=True)
time.sleep(120)
"""


def running(pid: int) -> bool:
    state = subprocess.run(["ps", "-p", str(pid), "-o", "stat="], capture_output=True, text=True).stdout.strip()
    return bool(state) and not state.startswith("Z")


class ServerRequestsTest(unittest.TestCase):
    def setUp(self):
        self.temp = TempDir()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "backend"
        (self.repo / "tools").mkdir(parents=True)
        (self.repo / "templates").mkdir()
        (self.repo / "paper_writing_cli.py").touch()
        self.child_file = self.root / "child.pid"
        self.env = {k: v for k, v in os.environ.items() if not k.startswith(("PAPER_ORCHESTRA", "PO_"))}
        self.env.update(HOME=str(self.root), USERPROFILE=str(self.root), PAPER_ORCHESTRA_PLUGIN_DATA=str(self.root / "data"),
                        PAPER_ORCHESTRA_DB=str(self.root / "t.db"), PAPER_ORCHESTRA_REPO=str(self.repo),
                        PAPER_ORCHESTRA_PYTHON=sys.executable, PO_TEST_CHILD=str(self.child_file))
        self.last_id = 0

    def tool_script(self, source: str) -> None:
        (self.repo / "tools" / "check_providers.py").write_text(source, encoding="utf-8")

    def start(self) -> None:
        self.server = subprocess.Popen([sys.executable, str(SERVER)], env=self.env, stdin=subprocess.PIPE,
                                       stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8")
        self.replies = queue.Queue()
        self.reader = threading.Thread(target=lambda: [self.replies.put(json.loads(line)) for line in self.server.stdout], daemon=True)
        self.reader.start()
        self.addCleanup(self.stop)

    def stop(self) -> None:
        self.server.terminate()
        self.server.wait(10)
        self.reader.join(5)
        self.server.stdin.close()
        self.server.stdout.close()

    def send(self, message) -> None:
        self.server.stdin.write(json.dumps(message) + "\n")
        self.server.stdin.flush()

    def request(self, method: str, **params) -> int:
        self.last_id += 1
        self.send({"jsonrpc": "2.0", "id": self.last_id, "method": method, "params": params})
        return self.last_id

    def tool(self, name: str, **arguments) -> int:
        return self.request("tools/call", name=name, arguments=arguments)

    def reply(self, timeout: float = 20):
        return self.replies.get(timeout=timeout)

    def child(self) -> int:
        """Pid of the process the slow tool started, once it runs."""
        deadline = time.monotonic() + 20
        while not self.child_file.exists():
            self.assertLess(time.monotonic(), deadline, "the tool did not start")
            time.sleep(0.02)
        return int(self.child_file.read_text())

    def assert_ends(self, *pids: int) -> None:
        deadline = time.monotonic() + 8
        while any(map(running, pids)) and time.monotonic() < deadline:
            time.sleep(0.05)
        left = [pid for pid in pids if running(pid)]
        for pid in left:
            os.kill(pid, signal.SIGKILL)
        self.assertEqual(left, [], "still running")

    def test_a_slow_tool_does_not_hold_up_ping_or_other_tools(self):
        self.tool_script("import json, time\ntime.sleep(2)\nprint(json.dumps({'ok': True}))\n")
        self.start()
        slow = self.tool("po_check_providers")
        ping = self.request("ping")
        other = self.tool("po_projects", action="list")
        self.assertEqual([self.reply()["id"] for _ in range(3)], [ping, other, slow])

    def test_calls_sent_together_run_in_order(self):
        self.start()
        for i in range(12):
            self.tool("po_compute_and_memory", action="save_memory", memory_id="m", title="t", content=str(i))
        listed = self.tool("po_compute_and_memory", action="list_memories")
        replies = {r["id"]: r["result"] for r in (self.reply() for _ in range(13))}
        self.assertEqual([m["content"] for m in replies[listed]["structuredContent"]["memories"]], ["11"])

    @unittest.skipIf(os.name == "nt", "looks at processes with ps")
    def test_cancelling_stops_everything_the_tool_started(self):
        self.tool_script(SLOW_TOOL)
        self.start()
        call = self.tool("po_check_providers")
        child = self.child()
        self.send({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": call}})
        self.assert_ends(child)
        ping = self.request("ping")
        self.assertEqual(self.reply()["id"], ping)  # the cancelled request itself gets no answer
        self.assertTrue(self.replies.empty())

    @unittest.skipIf(os.name == "nt", "looks at processes with ps")
    def test_a_tool_that_times_out_leaves_nothing_running(self):
        self.tool_script(SLOW_TOOL)
        with mock.patch.dict(os.environ, self.env):
            mod, ctx = load_server(str(self.root / "data"))
            with self.assertRaisesRegex(RuntimeError, "stopped after 5 s"):
                ctx.run_json_tool("tools/check_providers.py", [], timeout=5)
        self.assert_ends(self.child())

    @unittest.skipIf(os.name == "nt", "looks at processes with ps")
    def test_the_server_and_its_tools_end_with_the_host(self):
        self.tool_script(SLOW_TOOL)
        for name, end in (("host killed", "kill"), ("server told to stop", "terminate")):
            with self.subTest(name):
                self.child_file.unlink(missing_ok=True)
                with subprocess.Popen([sys.executable, "-c", HOST, sys.executable, str(SERVER)], env=self.env,
                                      stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True) as host:
                    server, child = int(host.stdout.readline()), self.child()
                    if end == "kill":
                        host.kill()
                    else:
                        os.kill(server, signal.SIGTERM)
                    try:
                        self.assert_ends(server, child)
                    finally:
                        host.kill()

    def test_a_replaced_key_is_used_and_still_hidden(self):
        self.tool_script("import json, os\nprint(json.dumps({'ok': True, 'model': os.environ.get('DEMO_MODEL'),"
                         " 'keys': [os.environ.get('DEMO_API_KEY'), 'first-key-0001', 'second-key-0002']}))\n")
        env_file = self.repo / ".env"
        env_file.write_text("DEMO_API_KEY=first-key-0001\nDEMO_MODEL=old\n", encoding="utf-8")
        self.start()
        self.tool("po_check_providers")
        self.assertEqual(self.reply()["result"]["structuredContent"]["model"], "old")
        env_file.write_text("DEMO_API_KEY=second-key-0002\nDEMO_MODEL=new\n", encoding="utf-8")
        self.tool("po_check_providers")
        result = self.reply()["result"]["structuredContent"]
        self.assertEqual(result["model"], "new")
        self.assertEqual(result["keys"], ["***REDACTED***"] * 3)

    def test_batches_and_malformed_messages_are_answered(self):
        self.start()
        self.send([{"jsonrpc": "2.0", "id": "a", "method": "ping"}, {"jsonrpc": "2.0", "method": "notifications/initialized"},
                   {"jsonrpc": "2.0", "id": "b", "method": "tools/call", "params": {"name": "po_projects", "arguments": {"action": "list"}}}])
        self.assertEqual([r["id"] for r in self.reply()], ["a", "b"])
        for message in (5, [], {"jsonrpc": "2.0", "id": {}, "method": "tools/call"}):
            self.send(message)
            self.assertEqual(self.reply()["error"]["code"], -32600, message)
        self.send({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": [1]})
        self.assertEqual(self.request("ping"), self.reply()["id"])

    def test_text_content_is_the_structured_result_without_padding(self):
        self.start()
        self.tool("po_check_environment")
        result = self.reply()["result"]
        text = result["content"][0]["text"]
        self.assertEqual(json.loads(text), result["structuredContent"])
        self.assertEqual(text, json.dumps(result["structuredContent"], ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    unittest.main()
