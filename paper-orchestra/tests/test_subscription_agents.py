"""Subscription mode: PO_HOST_AGENT=claude-code / codex / antigravity / qoder / codebuddy / auto.

Offline: each CLI is a small fake script that records its arguments, stdin and
environment and answers in that CLI's own JSON output format.
"""

import json
import os
import stat
import sys
import tempfile
import unittest
from unittest import mock

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, REPO_ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fake_llm_server import IsolatedEnv, reset_provider_caches  # noqa: E402

FAKE_CLI = r'''#!__PYTHON__
import json, os, sys
name = os.path.basename(sys.argv[0])
args = sys.argv[1:]
if args[:1] == ["--version"]:
    print(name + " 9.9.9 (fake)")
    sys.exit(0)
stdin = "" if sys.stdin.isatty() else sys.stdin.read()
files = {}
for fn in os.listdir("."):
    with open(fn, encoding="utf-8") as f:
        files[fn] = f.read()
watched = ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY", "GEMINI_API_KEY",
           "CODEBUDDY_API_KEY")
with open(os.environ["FAKE_CLI_LOG"], "a", encoding="utf-8") as f:
    f.write(json.dumps({"name": name, "args": args, "stdin": stdin, "cwd": os.getcwd(), "files": files,
                        "keys": sorted(k for k in watched if os.environ.get(k)),
                        "host_agent": os.environ.get("PO_HOST_AGENT", "")}) + "\n")
mode = os.environ.get("FAKE_CLI_MODE", "ok")
answer = os.environ.get("FAKE_CLI_ANSWER", '{"ok": true}')
if os.environ.get("FAKE_CLI_SLEEP"):
    import time
    time.sleep(float(os.environ["FAKE_CLI_SLEEP"]))
if mode == "login":
    sys.stderr.write("Not logged in · Please run /login\n")
    sys.exit(1)
if mode == "fail_with_answer":  # a failure that leaves part of the answer on stdout and nothing on stderr
    text = "PRIVATE-ANSWER-TEXT " + answer
    print(json.dumps({"status": "success", "response": text}) if "json" in args else text)
    sys.exit(3)
if name == "codex":
    as_json = "--json" in args
    if not as_json:
        print(answer)
        sys.exit(0)
    print(json.dumps({"type": "thread.started", "thread_id": "t1"}))
    print(json.dumps({"type": "turn.started"}))
    print("2026-01-01T00:00:00Z ERROR some log line on the same stream")
    if mode == "limit":
        print(json.dumps({"type": "turn.failed", "error": {"message": "You've hit your usage limit."}}))
        sys.exit(1)
    print(json.dumps({"type": "item.completed", "item": {"id": "i0", "type": "reasoning", "text": "thinking"}}))
    print(json.dumps({"type": "item.completed", "item": {"id": "i1", "type": "agent_message", "text": answer}}))
    print(json.dumps({"type": "turn.completed", "usage": {"input_tokens": 900, "cached_input_tokens": 100,
                                                          "output_tokens": 44, "reasoning_output_tokens": 7}}))
    sys.exit(0)
if "json" not in args:
    print(answer)
    sys.exit(0)
if name == "agy":
    print(json.dumps({"conversation_id": "c1", "status": "error" if mode == "limit" else "success",
                      "response": "" if mode == "limit" else answer,
                      "error": "quota exceeded for this plan" if mode == "limit" else None, "num_turns": 1,
                      "usage": {"input_tokens": 700, "output_tokens": 33, "thinking_tokens": 5,
                                "cache_read_tokens": 3000, "total_tokens": 738}}))
    sys.exit(1 if mode == "limit" else 0)
if mode == "limit":
    print(json.dumps({"type": "result", "subtype": "error_during_execution", "is_error": True,
                      "result": "Claude usage limit reached. Your limit will reset at 3pm."}))
    sys.exit(1)
print(json.dumps({"type": "result", "subtype": "success", "is_error": False, "num_turns": 1, "result": answer,
                  "total_cost_usd": 0.01, "session_id": "s1",
                  "usage": {"input_tokens": 2, "cache_creation_input_tokens": 1663, "cache_read_input_tokens": 35,
                            "output_tokens": 21}}))
'''

BINARIES = {"claude-code": "claude", "codex": "codex", "antigravity": "agy", "qoder": "qodercli",
            "codebuddy": "codebuddy"}
CLI_ENVS = ["CLAUDE_CODE_CLI", "CODEX_CLI", "ANTIGRAVITY_CLI", "QODER_CLI", "CODEBUDDY_CLI", "MUSE_CLI"]


@unittest.skipIf(sys.platform.startswith("win"), "the fake CLIs are POSIX scripts")
class SubscriptionAgentTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.bin = os.path.join(self.tmp.name, "bin")
        os.mkdir(self.bin)
        for binary in BINARIES.values():
            path = os.path.join(self.bin, binary)
            with open(path, "w", encoding="utf-8") as f:
                f.write(FAKE_CLI.replace("__PYTHON__", sys.executable))
            os.chmod(path, os.stat(path).st_mode | stat.S_IEXEC)
        self.log = os.path.join(self.tmp.name, "calls.jsonl")
        tunables = [f"PO_{p}_{k}" for p in ("CLAUDE_CODE", "CODEX", "ANTIGRAVITY", "QODER", "CODEBUDDY", "AGENT")
                    for k in ("JSON", "LEAN", "REASONING_EFFORT", "EXTRA_ARGS", "ALLOW_API_KEY", "MAX_STEPS",
                              "TIMEOUT", "CONCURRENCY")]
        self.iso = IsolatedEnv(extra_names=CLI_ENVS + tunables + [
            "PO_HOST_AGENT", "PO_HOST_AGENT_STRICT", "PO_HOST_PLATFORM", "CLAUDECODE", "FAKE_CLI_LOG",
            "FAKE_CLI_MODE", "FAKE_CLI_ANSWER", "FAKE_CLI_SLEEP", "PO_AUTO_MODEL", "PO_DEFAULT_PROVIDER", "PO_PROVIDERS_FILE",
            "ANTHROPIC_AUTH_TOKEN", "CODEX_API_KEY", "CODEBUDDY_API_KEY", "CLAUDE_CODE_DEFAULT_MODEL",
            "CODEX_DEFAULT_MODEL", "PATH", "HOME",
        ])
        self.iso.__enter__()
        for name in tunables + ["FAKE_CLI_MODE", "FAKE_CLI_ANSWER", "FAKE_CLI_SLEEP", "PO_HOST_AGENT_STRICT",
                                "PO_HOST_PLATFORM",
                                "CLAUDECODE"] + CLI_ENVS:
            os.environ.pop(name, None)
        # The desktop fallback also searches Homebrew and /usr/local independently of
        # PATH and HOME. Don't let a developer's signed-in CLI participate in offline tests.
        fallback = mock.patch("utils.agent_cli_utils._install_dirs", return_value=[])
        fallback.start()
        self.addCleanup(fallback.stop)
        os.environ.update({"PATH": self.bin + os.pathsep + "/usr/bin" + os.pathsep + "/bin",
                           "HOME": self.tmp.name, "FAKE_CLI_LOG": self.log,
                           "PO_PROVIDERS_FILE": os.path.join(self.tmp.name, "providers.json")})
        self.reset()

    def reset(self):
        import utils.providers as P
        from utils import agent_cli_utils

        P._auto_cache.clear()
        agent_cli_utils._semaphores.clear()  # PO_<P>_CONCURRENCY is read when a CLI's slot is first made
        reset_provider_caches()

    def tearDown(self):
        self.iso.__exit__(None, None, None)
        self.reset()
        self.tmp.cleanup()

    def use(self, agent):
        os.environ["PO_HOST_AGENT"] = agent
        self.reset()

    def calls(self):
        if not os.path.exists(self.log):
            return []
        with open(self.log, encoding="utf-8") as f:
            return [json.loads(line) for line in f if line.strip()]

    def ask(self, model="gpt-6.2-sol", system="Be terse."):
        from utils import llm_backend_utils as L

        return L.call_llm_with_text_prompt("Write the outline.", model,
                                           generation_configs={"system_instruction": system})

    # ---- names and routing -------------------------------------------------
    def test_friendly_names_map_to_the_cli_providers(self):
        from utils.providers import get_provider, host_agent, resolve_model

        for given, name in (("claude", "claude-code"), ("Claude-Code", "claude-code"), ("chatgpt", "codex"),
                            ("agy", "antigravity"), ("workbuddy", "codebuddy"), ("qodercli", "qoder")):
            self.use(given)
            self.assertEqual(host_agent(), name, given)
            spec, model = resolve_model("claude-sonnet-5-5")
            self.assertEqual((spec.name, spec.kind, model), (name, "cli", ""), given)
            self.assertTrue(get_provider(name).has_credentials())
        # "claude" stays the Anthropic API when it is written as a model prefix.
        self.use("off")
        self.assertEqual(get_provider("claude").name, "anthropic")

    def test_every_task_runs_on_the_subscription(self):
        from utils import llm_backend_utils as L

        os.environ["OPENAI_API_KEY"] = "sk-test-other-provider-000000"
        self.use("codex")
        self.assertEqual(set(L.describe_auto_routing().values()), {"codex:default"})
        self.assertEqual(L.credential_problems(["auto"]), [])
        self.assertEqual(L.literature_search_backend(), ("", ""))
        self.assertEqual(L.resolve_image_model("auto"), "")

    def test_auto_prefers_the_hosting_platform_then_the_first_installed(self):
        from utils.providers import host_agent

        self.use("auto")
        self.assertEqual(host_agent(), "claude-code")  # first of AUTO_ORDER on PATH
        os.environ["PO_HOST_PLATFORM"] = "workbuddy"
        self.assertEqual(host_agent(), "codebuddy")
        os.environ["PO_HOST_PLATFORM"] = "codex"
        self.assertEqual(host_agent(), "codex")
        os.environ["PO_HOST_PLATFORM"] = ""
        os.remove(os.path.join(self.bin, "claude"))
        self.reset()
        self.assertEqual(host_agent(), "codex")

    def test_auto_stays_off_when_no_cli_is_installed(self):
        from utils import llm_backend_utils as L
        from utils.providers import host_agent, resolve_model

        for binary in BINARIES.values():
            os.remove(os.path.join(self.bin, binary))
        os.environ["OPENAI_API_KEY"] = "sk-test-other-provider-000000"
        self.use("auto")
        self.assertEqual(host_agent(), "")
        self.assertEqual(resolve_model("gpt-6.2-sol")[0].name, "openai")
        self.assertNotIn("cli", {resolve_model(m)[0].kind for m in L.describe_auto_routing().values()})

    # ---- the calls ---------------------------------------------------------
    def test_claude_code_call(self):
        from utils import usage_tracker

        os.environ["ANTHROPIC_API_KEY"] = "sk-ant-must-not-reach-the-cli"
        os.environ["PO_CLAUDE_CODE_REASONING_EFFORT"] = "high"
        self.use("claude-code")
        usage_tracker.reset()
        self.assertEqual(self.ask()["parsed_response"], {"ok": True})
        (call,) = self.calls()
        args = call["args"]
        self.assertEqual(call["name"], "claude")
        self.assertEqual(args[0], "-p")
        self.assertEqual(args[args.index("--output-format") + 1], "json")
        self.assertEqual(args[args.index("--tools") + 1], "")  # no built-in tools
        for flag in ("--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands"):
            self.assertIn(flag, args)
        for bad in ("--dangerously-skip-permissions", "--bare", "--mcp-config", "--model"):
            self.assertNotIn(bad, args)
        system = args[args.index("--system-prompt") + 1]
        self.assertIn("Be terse.", system)
        self.assertIn("Do not use any tools", system)
        self.assertEqual(args[args.index("--effort") + 1], "high")
        self.assertEqual(call["stdin"], "Write the outline.")
        self.assertEqual(call["keys"], [])  # the subscription sign-in, never a pay-as-you-go key
        self.assertEqual(call["host_agent"], "off")  # a call cannot start further calls
        self.assertEqual(call["files"], {})
        self.assertFalse(os.path.exists(call["cwd"]))  # the scratch workspace is removed
        stats = json.dumps(usage_tracker.report())
        self.assertIn("claude-code", stats)
        self.assertIn("1700", stats)  # 2 new + 1663 cache-write + 35 cache-read input tokens

    def test_claude_code_model_long_system_prompt_and_allowed_key(self):
        os.environ["ANTHROPIC_API_KEY"] = "sk-ant-kept-on-request"
        os.environ["PO_CLAUDE_CODE_ALLOW_API_KEY"] = "1"
        self.use("claude")
        self.ask(model="claude-code:sonnet", system="S" * 7000)
        call = self.calls()[0]
        args = call["args"]
        self.assertEqual(args[args.index("--model") + 1], "sonnet")
        self.assertNotIn("S" * 100, args[args.index("--system-prompt") + 1])  # too long for a command line
        self.assertIn("<system_instructions>\n" + "S" * 7000, call["stdin"])
        self.assertEqual(call["keys"], ["ANTHROPIC_API_KEY"])

    def test_codex_call(self):
        from utils import usage_tracker

        os.environ["OPENAI_API_KEY"] = "sk-test-must-not-reach-the-cli"
        os.environ["CODEX_DEFAULT_MODEL"] = "gpt-6.2-sol"
        os.environ["PO_CODEX_REASONING_EFFORT"] = "low"
        self.use("codex")
        usage_tracker.reset()
        self.assertEqual(self.ask()["parsed_response"], {"ok": True})
        (call,) = self.calls()
        args = call["args"]
        self.assertEqual((call["name"], args[0], args[-1]), ("codex", "exec", "-"))
        self.assertEqual(args[args.index("--sandbox") + 1], "read-only")
        for flag in ("--json", "--skip-git-repo-check", "--ephemeral", "--ignore-user-config"):
            self.assertIn(flag, args)
        for bad in ("--dangerously-bypass-approvals-and-sandbox", "--full-auto", "--approve-for-me"):
            self.assertNotIn(bad, args)
        self.assertEqual(args[args.index("-m") + 1], "gpt-6.2-sol")
        self.assertIn('model_reasoning_effort="low"', args)
        self.assertEqual(os.path.realpath(args[args.index("-C") + 1]), os.path.realpath(call["cwd"]))
        for piece in ("Write the outline.", "Be terse.", "Do not use any tools"):
            self.assertIn(piece, call["stdin"])
        self.assertEqual(call["keys"], [])
        stats = json.dumps(usage_tracker.report())
        self.assertIn("900", stats)
        self.assertIn("44", stats)

    def test_antigravity_call_and_long_prompt(self):
        from utils import llm_backend_utils as L

        from utils import usage_tracker

        os.environ["GEMINI_API_KEY"] = "AIzaMUSTNOTREACHTHECLI"
        os.environ["PO_ANTIGRAVITY_REASONING_EFFORT"] = "high"
        usage_tracker.reset()
        self.use("antigravity")
        self.assertEqual(self.ask()["parsed_response"], {"ok": True})
        call = self.calls()[0]
        args = call["args"]
        self.assertEqual((call["name"], args[0]), ("agy", "-p"))
        self.assertEqual(args[args.index("--effort") + 1], "high")
        self.assertIn("--disable-slash-commands", args)
        for bad in ("--dangerously-skip-permissions", "--mode"):
            self.assertNotIn(bad, args)
        # agy reports cached input apart from input_tokens: 700 new + 3000 cached.
        self.assertIn("3700", json.dumps(usage_tracker.report()))
        self.assertIn("Write the outline.", args[1])
        self.assertIn("Be terse.", args[1])
        self.assertEqual(args[args.index("--output-format") + 1], "json")
        self.assertEqual(call["keys"], [])
        self.assertEqual(call["files"], {})
        # Too long for one argument: the prompt becomes a file in the empty workspace.
        L.call_llm_with_text_prompt("x" * 120_000, "auto")
        call = self.calls()[1]
        self.assertIn("prompt.md", call["args"][1])
        self.assertLess(len(call["args"][1]), 500)
        self.assertIn("x" * 120_000, call["files"]["prompt.md"])

    # ---- the agent panel ----------------------------------------------------
    def test_panel_settings_apply_to_the_next_call_and_calls_are_logged(self):
        from utils import agent_control, usage_tracker
        from utils import llm_backend_utils as L

        self.use("antigravity")
        usage_tracker.reset()
        L.resolve_task_model("auto", "outline")  # the step this thread works on
        self.ask()
        args = self.calls()[-1]["args"]
        self.assertNotIn("--model", args)
        self.assertNotIn("--effort", args)
        # The panel switches model and effort while the "run" goes on.
        agent_control.write_control({"agents": {"antigravity": {"model": "gemini-4-neon-high", "effort": "xhigh"}}})
        L.resolve_task_model("auto", "peer_review")
        self.ask()
        args = self.calls()[-1]["args"]
        self.assertEqual(args[args.index("--model") + 1], "gemini-4-neon-high")
        self.assertEqual(args[args.index("--effort") + 1], "xhigh")
        self.assertIn("gemini-4-neon-high", json.dumps(usage_tracker.report()))
        # Another CLI's setting does not leak into this one; clearing restores the defaults.
        agent_control.write_control({"agents": {"codex": {"model": "gpt-6.2-sol"}}})
        self.ask()
        self.assertNotIn("--model", self.calls()[-1]["args"])
        # Every call is in the activity log with its step, model, time and tokens; no prompt text.
        with open(agent_control.activity_path(), encoding="utf-8") as f:
            raw = f.read()
        self.assertNotIn("Write the outline.", raw)
        summary = agent_control.summarize(agent_control.read_events())
        self.assertEqual(summary["totals"]["calls"], 3)
        self.assertEqual(summary["running"], [])
        self.assertEqual([c["task"] for c in summary["recent"]], ["peer_review", "peer_review", "outline"])
        self.assertEqual(summary["recent"][1]["model"], "gemini-4-neon-high")
        self.assertEqual(summary["recent"][1]["effort"], "xhigh")
        self.assertEqual(summary["by_task"]["outline"]["input_tokens"], 3700)

    def test_panel_effort_outside_the_cli_levels_is_ignored_and_errors_are_logged(self):
        from utils import agent_control

        self.use("antigravity")
        agent_control.write_control({"agents": {"antigravity": {"effort": "ultra"}}})  # agy has no "ultra"
        self.ask()
        self.assertNotIn("--effort", self.calls()[-1]["args"])
        os.environ["PO_ANTIGRAVITY_REASONING_EFFORT"] = "low"  # ...so the configured effort still applies
        self.ask()
        args = self.calls()[-1]["args"]
        self.assertEqual(args[args.index("--effort") + 1], "low")
        os.environ["FAKE_CLI_MODE"] = "limit"
        with self.assertRaises(Exception):
            self.ask()
        last = agent_control.summarize(agent_control.read_events())["recent"][0]
        self.assertEqual(last["status"], "error")
        self.assertIn("quota", last["error"])

    def test_pause_holds_new_calls_until_resumed(self):
        import contextlib
        import io
        import threading
        import time as _time
        from utils import agent_control

        from utils import llm_backend_utils  # noqa: F401  (a cold import can outlast the wait below)

        self.use("antigravity")
        agent_control.PAUSE_POLL_SECONDS, saved = 0.05, agent_control.PAUSE_POLL_SECONDS
        err = io.StringIO()
        try:
            with contextlib.redirect_stderr(err):
                agent_control.write_control({"paused": True})
                done = threading.Event()
                threading.Thread(target=lambda: (self.ask(), done.set()), daemon=True).start()
                deadline = _time.time() + 15  # wait for the call to reach the pause, however slow the start
                while (_time.time() < deadline
                       and not agent_control.summarize(agent_control.read_events())["paused_waiting"]):
                    _time.sleep(0.05)
                _time.sleep(0.3)  # paused: it must stay put
                self.assertFalse(done.is_set())
                self.assertEqual(self.calls(), [])
                summary = agent_control.summarize(agent_control.read_events())
                self.assertEqual(len(summary["paused_waiting"]), 1)
                agent_control.write_control({"paused": False})
                self.assertTrue(done.wait(20))
            self.assertEqual(len(self.calls()), 1)
            # A pause is never silent: the console says where it comes from and how to lift it.
            self.assertIn(agent_control.control_path(), err.getvalue())
            self.assertIn("已继续", err.getvalue())
        finally:
            agent_control.PAUSE_POLL_SECONDS = saved

    def test_queued_calls_obey_a_pause_and_take_the_new_model(self):
        import threading
        import time as _time
        from utils import agent_control

        self.use("antigravity")
        os.environ.update({"PO_ANTIGRAVITY_CONCURRENCY": "1", "FAKE_CLI_SLEEP": "1.0"})
        self.reset()
        agent_control.PAUSE_POLL_SECONDS, saved = 0.05, agent_control.PAUSE_POLL_SECONDS
        try:
            first, second = threading.Event(), threading.Event()
            threading.Thread(target=lambda: (self.ask(), first.set()), daemon=True).start()
            _time.sleep(0.4)
            threading.Thread(target=lambda: (self.ask(), second.set()), daemon=True).start()
            _time.sleep(0.2)  # the second call now waits for the CLI's only slot
            agent_control.write_control({"paused": True, "agents": {"antigravity": {"model": "gemini-4-neon-low"}}})
            self.assertTrue(first.wait(20))
            _time.sleep(0.6)
            self.assertEqual(len(self.calls()), 1)  # the queued call did not start after the pause
            self.assertEqual(len(agent_control.summarize(agent_control.read_events())["running"]), 0)
            os.environ["FAKE_CLI_SLEEP"] = "0"
            agent_control.write_control({"paused": False, "agents": {"antigravity": {"model": "gemini-4-neon-low"}}})
            self.assertTrue(second.wait(20))
            args = self.calls()[-1]["args"]
            self.assertEqual(args[args.index("--model") + 1], "gemini-4-neon-low")
            recent = agent_control.summarize(agent_control.read_events())["recent"]
            self.assertLess(recent[0]["secs"], 1.0)  # timed from its own start, not from the queue
        finally:
            agent_control.PAUSE_POLL_SECONDS = saved

    def test_interrupted_call_still_logs_its_end(self):
        from unittest import mock
        from utils import agent_cli_utils, agent_control

        self.use("antigravity")
        with mock.patch.object(agent_cli_utils, "_run_prepared", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                agent_cli_utils.run_once("antigravity", "", "hi")
        summary = agent_control.summarize(agent_control.read_events())
        self.assertEqual(summary["running"], [])
        self.assertIn("KeyboardInterrupt", summary["recent"][0]["error"])
        self.assertTrue(agent_cli_utils._slot("antigravity").acquire(blocking=False))  # the slot was given back

    def test_logged_error_never_holds_answer_text(self):
        from utils import agent_cli_utils, agent_control

        self.use("antigravity")
        os.environ["FAKE_CLI_MODE"] = "fail_with_answer"
        with self.assertRaises(agent_cli_utils.AgentCliError) as caught:
            agent_cli_utils.run_once("antigravity", "", "hi")
        self.assertIn("PRIVATE-ANSWER-TEXT", str(caught.exception))  # the console still gets the clue...
        logged = agent_control.summarize(agent_control.read_events())["recent"][0]["error"]
        self.assertIn("exited with 3", logged)
        self.assertNotIn("PRIVATE-ANSWER-TEXT", logged)  # ...but the activity log never stores answer text
        with open(agent_control.activity_path(), encoding="utf-8") as f:
            self.assertNotIn("PRIVATE-ANSWER-TEXT", f.read())

    def test_hand_edited_control_file_never_breaks_a_call(self):
        from utils import agent_control

        self.use("antigravity")
        for content in ({"agents": ["antigravity"]}, {"agents": "antigravity"}, {"paused": "false"},
                        {"agents": {"antigravity": {"model": "gemini&calc.exe", "effort": 3}}}):
            with open(agent_control.control_path(), "w", encoding="utf-8") as f:
                json.dump(content, f)
            self.ask()
            args = self.calls()[-1]["args"]
            self.assertNotIn("--model", args, content)
            self.assertNotIn("--effort", args, content)

    def test_panel_setting_in_force_is_printed_once(self):
        import contextlib
        import io
        from utils import agent_control

        self.use("antigravity")
        agent_control.write_control({"agents": {"antigravity": {"model": "gemini-4-neon-high", "effort": "low"}}})
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.ask()
            self.ask()
        lines = [x for x in out.getvalue().splitlines() if x.startswith("[agent panel]")]
        self.assertEqual(len(lines), 1, out.getvalue())
        self.assertIn("gemini-4-neon-high", lines[0])

    def test_sub_steps_keep_their_own_label(self):
        from utils import agent_control
        from utils import llm_backend_utils as L

        self.use("antigravity")
        os.environ["PO_HOST_AGENT_STRICT"] = "0"
        for task in ("relevance_screen", "plot_style", "plot_caption"):
            L.resolve_task_model("auto", task)
            self.assertEqual(agent_control.current_task(), task)
        L.describe_auto_routing()
        self.assertEqual(agent_control.current_task(), "plot_caption")

    def test_qoder_and_codebuddy_calls(self):
        os.environ["PO_AGENT_MAX_STEPS"] = "3"  # the shared fallback of PO_<P>_MAX_STEPS
        for agent, binary, out_flag in (("qoder", "qodercli", "-o"), ("codebuddy", "codebuddy", "--output-format")):
            self.use(agent)
            self.assertEqual(self.ask()["parsed_response"], {"ok": True}, agent)
            call = self.calls()[-1]
            args = call["args"]
            self.assertEqual((call["name"], args[0]), (binary, "-p"))
            self.assertEqual(args[args.index(out_flag) + 1], "json")
            self.assertEqual(args[args.index("--tools") + 1], "")
            self.assertEqual(args[args.index("--max-turns") + 1], "3")
            self.assertIn("--strict-mcp-config", args)
            self.assertNotIn("--disable-slash-commands", args)  # a Claude Code flag only
            for bad in ("--dangerously-skip-permissions", "-y", "--yolo"):
                self.assertNotIn(bad, args)
            self.assertIn("Be terse.", args[args.index("--system-prompt") + 1])
            self.assertEqual(call["stdin"], "Write the outline.")
        qoder_args = self.calls()[0]["args"]
        self.assertEqual(os.path.realpath(qoder_args[qoder_args.index("-w") + 1]),
                         os.path.realpath(self.calls()[0]["cwd"]))

    def test_plain_output_and_extra_args(self):
        from utils import llm_backend_utils as L

        os.environ.update({"PO_CLAUDE_CODE_JSON": "0", "PO_CLAUDE_CODE_LEAN": "0",
                           "PO_CLAUDE_CODE_EXTRA_ARGS": "--safe-mode", "FAKE_CLI_ANSWER": '{"title": "x"}'})
        self.use("claude-code")
        out = L.call_llm_with_text_prompt("hi", "auto", return_json=False)
        self.assertEqual(out["raw_response"], '{"title": "x"}')  # a JSON answer is not taken for an envelope
        args = self.calls()[0]["args"]
        self.assertIn("--safe-mode", args)
        for off in ("--output-format", "--tools", "--system-prompt"):
            self.assertNotIn(off, args)
        self.assertIn("Do not use any tools", self.calls()[0]["stdin"])

    # ---- failures ----------------------------------------------------------
    def test_limit_and_login_errors(self):
        from utils.agent_cli_utils import AgentCliError, run_once

        for agent in ("claude-code", "codex", "antigravity"):
            os.environ["FAKE_CLI_MODE"] = "limit"
            with self.assertRaises(AgentCliError) as ctx:
                run_once(agent, "", "hi")
            self.assertIn("额度", str(ctx.exception), agent)
            self.assertIn("resume_run", str(ctx.exception), agent)
            self.assertFalse(ctx.exception.fatal, agent)
            os.environ["FAKE_CLI_MODE"] = "login"
            with self.assertRaises(AgentCliError) as ctx:
                run_once(agent, "", "hi")
            self.assertTrue(ctx.exception.fatal, agent)
            self.assertIn("登录", str(ctx.exception), agent)

    def test_missing_cli_is_reported_with_install_steps(self):
        from utils import llm_backend_utils as L
        from utils.agent_cli_utils import AgentCliError, run_once

        os.remove(os.path.join(self.bin, "codex"))
        self.use("codex")
        problems = L.credential_problems(["auto"])
        self.assertEqual(len(problems), 1)
        self.assertIn("CODEX_CLI", problems[0])
        with self.assertRaises(AgentCliError) as ctx:
            run_once("codex", "", "hi")
        self.assertIn("npm install -g @openai/codex", str(ctx.exception))

    def test_check_providers_does_not_spend_a_prompt(self):
        import importlib.util

        self.use("qoder")
        spec = importlib.util.spec_from_file_location("check_providers_tool_sub",
                                                      os.path.join(REPO_ROOT, "tools", "check_providers.py"))
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        rows = {r["name"]: r for r in tool.check_providers(True, [], 20.0)}
        self.assertTrue(rows["qoder"]["configured"])
        self.assertTrue(rows["qoder"]["ok"], rows["qoder"])
        self.assertEqual(self.calls(), [])  # only `qodercli --version` ran


if __name__ == "__main__":
    unittest.main()
