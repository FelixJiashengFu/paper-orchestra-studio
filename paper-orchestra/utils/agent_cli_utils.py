"""Host-agent ("cli") providers: the LLM is an agent CLI the user is already signed in to.

Every generation step is one headless run of an official, unmodified agent CLI
on this machine, so it is paid for by the user's own subscription (or whatever
that CLI is signed in with) and no LLM API key is involved:

    name          command                       typical sign-in
    muse          muse exec                     Meta Muse
    claude-code   claude -p                     Claude Pro / Max / Team
    codex         codex exec                    ChatGPT Plus / Pro / Business
    antigravity   agy -p                        Google AI Pro / Ultra
    qoder         qodercli -p                   Qoder Pro / credits
    codebuddy     codebuddy -p                  CodeBuddy / WorkBuddy plan

What this module does and does not do
    It starts the CLI the user installed and signed in to, as a child process,
    with the prompt on stdin (or in a file / argument where the CLI wants
    that). It never reads, copies or forwards the CLI's credentials, never
    talks to the vendor's servers itself, and never listens on a port: there
    is nothing here another person or machine could use. Pay-as-you-go keys in
    the environment (ANTHROPIC_API_KEY, OPENAI_API_KEY, ...) are removed from
    the child's environment so a run cannot silently move from the
    subscription to per-token billing.

How a call is made
    The CLI runs in a fresh, empty workspace with its tools switched off where
    it has a switch for that, so the agent has nothing to act on and is used as
    a plain text model. The answer and the token counts are read from the
    CLI's JSON output (`--json` / `--output-format json`); plain stdout is the
    answer when JSON is off.

Environment (<P> is the provider name in upper case with "_" for "-":
MUSE, CLAUDE_CODE, CODEX, ANTIGRAVITY, QODER, CODEBUDDY; every PO_<P>_X falls
back to PO_AGENT_X)
    PO_HOST_AGENT          the provider every step uses, or "auto" (see
                           utils.providers.host_agent).
    <P>_CLI                path of the binary (default: found on PATH, then the
                           usual install folders).
    <P>_DEFAULT_MODEL      model id; unset = whatever the CLI is set to use.
    PO_<P>_REASONING_EFFORT  effort level; unset = the CLI's own setting.
    PO_<P>_TIMEOUT         seconds for one call (default 1800).
    PO_<P>_MAX_STEPS       model turns allowed in one call.
    PO_<P>_CONCURRENCY     calls running at once (default 2).
    PO_<P>_JSON            0 = plain stdout instead of JSON output.
    PO_<P>_LEAN            0 = keep the CLI's own tools, MCP servers and
                           system prompt (slower, and each call carries them).
    PO_<P>_EXTRA_ARGS      extra arguments for the CLI (shell-split).
    PO_<P>_ALLOW_API_KEY   1 = leave the vendor's API key in the child's
                           environment (the call may then be billed per token).

Live control (utils.agent_control; tools/agent_panel.py or the live workbench)
    Before every call the model and effort set in the panel are read once
    (they win over the model ref, <P>_DEFAULT_MODEL and PO_<P>_REASONING_EFFORT,
    and the first call using a setting prints one console line naming it), a
    pause there holds new calls, queued ones included, and each call's start
    and end (step, model, time, tokens; no prompt text) go to the activity log.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple

from utils import agent_control, usage_tracker

EFFORTS = ("none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra")

# Told to the agent before every prompt: answer as a text model, touch nothing.
TEXT_ONLY_PREAMBLE = (
    "You are being called as a plain text-generation model by an automated pipeline.\n"
    "Rules for this turn:\n"
    "- Do not use any tools: no shell commands, no file reads or writes, no web access, no sub-agents.\n"
    "- Do not ask questions and do not describe what you are doing.\n"
    "- Reply with the requested output only, exactly in the format the task asks for "
    "(for JSON: the JSON alone, no code fence, no commentary).\n"
)

# For a CLI that takes the prompt as an argument only, when the prompt is too
# long for one: the prompt is a file in the (otherwise empty) workspace.
PROMPT_FILE_NAME = "prompt.md"
READ_FILE_PROMPT = (
    f"The complete task is in the file {PROMPT_FILE_NAME} in the current directory. Read that one file, "
    "then follow it exactly. Use no other tool, read no other file, write nothing, and reply with the "
    "requested output only."
)


@dataclass(frozen=True)
class AgentCli:
    """One agent CLI that can serve as the model. `style` picks the command line."""

    name: str                       # provider name in utils.providers
    label: str                      # product name, for messages
    binaries: Tuple[str, ...]       # executable names, first found wins
    style: str                      # "muse" | "claude" | "codex" | "agy"
    plan: str                       # the sign-in a run is normally charged to
    install: str                    # how to install and sign in (shown when missing)
    key_envs: Tuple[str, ...] = ()  # pay-as-you-go keys kept out of the child's environment
    aliases: Tuple[str, ...] = ()   # other spellings PO_HOST_AGENT accepts
    efforts: Tuple[str, ...] = ()   # effort levels the CLI takes ("" = no effort flag)
    max_steps: int = 2              # default model turns for one call
    verified: str = ""              # what has actually been run, for the docs and po_check


AGENT_CLIS: Dict[str, AgentCli] = {c.name: c for c in (
    AgentCli(
        name="muse", label="Muse Code", binaries=("muse",), style="muse", plan="Meta Muse",
        install="curl -fsSL https://dev.meta.ai/install.sh | bash，然后运行一次 `muse` 完成登录",
        key_envs=("META_API_KEY",), aliases=("meta", "muse-code", "musecode"), efforts=EFFORTS, max_steps=8,
        verified="headless flags and JSON events measured on Muse Code 1.4.14 / 1.4.25 (macOS)",
    ),
    AgentCli(
        name="claude-code", label="Claude Code", binaries=("claude",), style="claude",
        plan="Claude Pro / Max / Team / Enterprise",
        install="npm install -g @anthropic-ai/claude-code（或官方安装脚本），然后运行一次 `claude` 并 /login",
        key_envs=("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"),
        aliases=("claude", "claudecode", "claude-cli", "cc"),
        efforts=("low", "medium", "high", "xhigh", "max"),
        verified="a real `claude -p` call with these flags on Claude Code 2.1.335 (Linux)",
    ),
    AgentCli(
        name="codex", label="OpenAI Codex CLI", binaries=("codex",), style="codex",
        plan="ChatGPT Plus / Pro / Business / Enterprise",
        install="npm install -g @openai/codex，然后运行 `codex login` 选择 Sign in with ChatGPT",
        key_envs=("OPENAI_API_KEY", "CODEX_API_KEY"), aliases=("chatgpt", "codex-cli", "openai-codex"),
        efforts=("none", "minimal", "low", "medium", "high", "xhigh"),
        verified="flags checked against `codex exec --help` 0.173.0; event format from the Codex docs; "
                 "no signed-in run yet",
    ),
    AgentCli(
        name="antigravity", label="Google Antigravity CLI", binaries=("agy",), style="agy",
        plan="Google AI Pro / Ultra（个人 Google 账号）",
        install="按 https://antigravity.google/docs/install 安装 Antigravity CLI，然后运行一次 `agy` 完成 Google 登录",
        key_envs=("GEMINI_API_KEY", "GOOGLE_API_KEY"), aliases=("agy", "gemini-cli", "google-antigravity"),
        efforts=("low", "medium", "high", "xhigh", "max"),
        verified="real signed-in calls through call_agent_cli on Antigravity CLI 1.5.22 (Windows), "
                 "including a 37k-character prompt read from prompt.md",
    ),
    AgentCli(
        name="qoder", label="Qoder CLI", binaries=("qodercli", "qoder"), style="claude",
        plan="Qoder 账号的 Credits / Pro",
        install="npm install -g @qoder-ai/qodercli，然后运行 `qodercli login`",
        aliases=("qodercli", "qoder-cli"), efforts=("low", "medium", "high"),
        verified="flags checked against `qodercli --help` 1.1.104; no signed-in run yet",
    ),
    AgentCli(
        name="codebuddy", label="CodeBuddy Code (WorkBuddy)", binaries=("codebuddy", "cbc"), style="claude",
        plan="CodeBuddy / WorkBuddy 账号的套餐",
        install="npm install -g @tencent-ai/codebuddy-code，然后运行一次 `codebuddy` 并 /login",
        key_envs=("CODEBUDDY_API_KEY",), aliases=("workbuddy", "cbc", "codebuddy-code", "workbuddy-code"),
        efforts=("minimal", "low", "medium", "high", "xhigh", "max"),
        verified="flags checked against `codebuddy --help` 2.188.1; no signed-in run yet",
    ),
)}

# Order "auto" tries when nothing says which agent is hosting the run.
AUTO_ORDER = ("claude-code", "codex", "antigravity", "qoder", "codebuddy", "muse")

# What each CLI's own flags differ in, for the Claude Code-shaped ones.
_CLAUDE_STYLE = {
    "claude-code": {"output": "--output-format", "cwd": "", "effort": "--effort"},
    "qoder": {"output": "-o", "cwd": "-w", "effort": "--reasoning-effort"},
    "codebuddy": {"output": "--output-format", "cwd": "", "effort": "--effort"},
}

_semaphores: Dict[str, threading.BoundedSemaphore] = {}
_semaphore_lock = threading.Lock()


class AgentCliError(RuntimeError):
    """The CLI could not be run or reported a failure. `fatal` = retrying cannot help.

    `log_message` is what goes into the activity log (agent_control). It never holds any of the
    model's answer, which the console message may quote when the CLI wrote nothing to stderr.
    """

    def __init__(self, message: str, fatal: bool = False, log_message: Optional[str] = None):
        super().__init__(message)
        self.fatal = fatal
        self.log_message = message if log_message is None else log_message


def canonical_name(name: str) -> str:
    """'claude' / 'chatgpt' / 'agy' / 'workbuddy' -> the provider name, or "" when unknown."""
    key = (name or "").strip().lower().replace("_", "-")
    if key in AGENT_CLIS:
        return key
    for cli in AGENT_CLIS.values():
        if key in cli.aliases:
            return cli.name
    return ""


def get_cli(name: str) -> AgentCli:
    cli = AGENT_CLIS.get(canonical_name(name))
    if cli is None:
        raise AgentCliError(f"'{name}' is not a known agent CLI (known: {', '.join(AGENT_CLIS)}).", fatal=True)
    return cli


def env_prefix(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "_", canonical_name(name) or name).upper()


def _opt(name: str, key: str) -> str:
    """PO_<P>_<KEY>, else PO_AGENT_<KEY>."""
    return os.getenv(f"PO_{env_prefix(name)}_{key}", "").strip() or os.getenv(f"PO_AGENT_{key}", "").strip()


def _int_opt(name: str, key: str, default: int, low: int, high: int) -> int:
    try:
        return max(low, min(high, int(_opt(name, key) or default)))
    except ValueError:
        return default


def _flag_on(name: str, key: str, default: bool = True) -> bool:
    value = _opt(name, key).lower()
    if not value:
        return default
    return value not in ("0", "off", "false", "no")


def _slot(name: str = "muse") -> threading.BoundedSemaphore:
    with _semaphore_lock:
        if name not in _semaphores:
            _semaphores[name] = threading.BoundedSemaphore(_int_opt(name, "CONCURRENCY", 2, 1, 16))
        return _semaphores[name]


def _is_exe(path: str) -> bool:
    return os.path.isfile(path) and os.access(path, os.X_OK)


def _install_dirs() -> List[str]:
    home = os.path.expanduser("~")
    dirs = [os.path.join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin",
            os.path.join(home, ".npm-global", "bin"), os.path.join(home, ".bun", "bin"),
            os.path.join(home, ".claude", "local"), os.path.join(home, ".codex", "bin"),
            os.path.join(home, ".gemini", "bin")]  # where the Antigravity CLI installs `agy`
    appdata = os.getenv("APPDATA", "").strip()
    if appdata:
        dirs.append(os.path.join(appdata, "npm"))
    return dirs


def find_cli(name: str = "muse") -> str:
    """Path of the agent CLI, or "" when it is not installed."""
    cli = AGENT_CLIS.get(canonical_name(name))
    binaries = cli.binaries if cli else (name,)
    explicit = os.getenv(f"{env_prefix(name)}_CLI", "").strip()
    if explicit:
        path = os.path.expanduser(explicit)
        return path if _is_exe(path) else ""
    for binary in binaries:
        found = shutil.which(binary)
        if found:
            return found
    for binary in binaries:
        for folder in _install_dirs():
            cand = os.path.join(folder, binary)
            for path in (cand, cand + ".exe", cand + ".cmd"):
                if _is_exe(path):
                    return path
    return ""


def installed_clis() -> List[str]:
    """Names of the agent CLIs found on this machine, in AUTO_ORDER."""
    return [name for name in AUTO_ORDER if find_cli(name)]


def cli_version(name: str = "muse", timeout: float = 15.0) -> str:
    """`<cli> --version` output (first line); raises AgentCliError when it cannot run."""
    path = find_cli(name)
    if not path:
        raise AgentCliError(_not_installed(name), fatal=True)
    try:
        proc = subprocess.run([path, "--version"], capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=timeout, stdin=subprocess.DEVNULL)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise AgentCliError(f"`{name} --version` could not run: {e}", fatal=True)
    out = (proc.stdout or proc.stderr or "").strip()
    if proc.returncode != 0:
        raise AgentCliError(f"`{name} --version` exited with {proc.returncode}: {out[-300:]}", fatal=True)
    return out.splitlines()[0].strip() if out else ""


def _not_installed(name: str) -> str:
    cli = AGENT_CLIS.get(canonical_name(name))
    if cli is None:
        return f"找不到 `{name}` 命令行；用 {env_prefix(name)}_CLI 指定它的路径。"
    return (
        f"找不到 `{cli.binaries[0]}` 命令行（{cli.label}）。请先安装并登录：{cli.install}；"
        f"或用 {env_prefix(cli.name)}_CLI 指定它的路径。"
    )


# Everything an agent could act with is switched off: the call is text in, text
# out. Measured on Muse Code 1.4.25 with a one-word prompt: 30k input tokens
# with these flags alone, 22k with `--preset empty` added (the rest is Muse
# Code's own system prompt and skill catalog, which no flag removes).
LEAN_FLAGS = (
    "--preset", "empty", "--disable-shell", "--disable-write", "--disable-web-tools", "--disable-reminders",
    "--disable-request-user-input", "--no-foreign-personal-context",
)

# A system prompt longer than this goes into the prompt body instead of the
# command line (Windows allows about 32k characters for a whole command).
_ARG_SYSTEM_LIMIT = 6000


def _arg_prompt_limit() -> int:
    """Longest prompt passed as one argument (Linux: 128 KiB per argument; Windows: 32k per command)."""
    return 20_000 if os.name == "nt" else 100_000


_call_local = threading.local()  # the effort fixed for the call this thread is preparing
_noted_overrides: set = set()


def _resolve_effort(cli: AgentCli, panel_effort: str = "") -> str:
    """The agent panel's effort (utils.agent_control) when this CLI takes it, else PO_<P>_REASONING_EFFORT."""
    for value in (panel_effort, _opt(cli.name, "REASONING_EFFORT")):
        effort = (value or "").strip().lower()
        if effort in cli.efforts:
            return effort
    return ""


def _effort(cli: AgentCli) -> str:
    # Inside run_once the effort is read once per call and pinned here, so a panel
    # save landing while the command is being built cannot change it halfway.
    pinned = getattr(_call_local, "pinned", None)
    if pinned and pinned[0] == cli.name:
        return pinned[1]
    return _resolve_effort(cli, agent_control.agent_override(cli.name)["effort"])


def _note_override(cli: AgentCli, override: Dict[str, str], model: str, effort: str) -> None:
    """One console line per process and setting when the agent panel's choice is in force."""
    if not (override.get("model") or override.get("effort") in cli.efforts):
        return  # nothing set, or only an effort this CLI does not take (ignored)
    key = (cli.name, model, effort)
    if key in _noted_overrides:
        return
    _noted_overrides.add(key)
    print(f"[agent panel] {cli.label}: 模型 {model or '默认'} · 挡位 {effort or '默认'}"
          f"（来自 {agent_control.control_path()}）", flush=True)


def _extra_args(cli: AgentCli) -> List[str]:
    extra = _opt(cli.name, "EXTRA_ARGS")
    return shlex.split(extra) if extra else []


def build_command(cli_path: str, prompt_file: str, workspace: str, model: str = "") -> List[str]:
    """The `muse exec` command line (kept for callers of the first version of this module)."""
    return _muse_command(AGENT_CLIS["muse"], cli_path, prompt_file, workspace, model)


def _muse_command(cli: AgentCli, cli_path: str, prompt_file: str, workspace: str, model: str) -> List[str]:
    cmd = [cli_path, "exec", "--prompt-file", prompt_file, "--workspace", workspace, "--no-session-log",
           "--max-model-steps", str(_int_opt(cli.name, "MAX_STEPS", cli.max_steps, 1, 64))]
    if _flag_on(cli.name, "JSON"):
        cmd.append("--json")
    if _flag_on(cli.name, "LEAN"):
        cmd += list(LEAN_FLAGS)
    if model:
        cmd += ["--model", model]
    if _effort(cli):
        cmd += ["--reasoning-effort", _effort(cli)]
    return cmd + _extra_args(cli)


@dataclass
class Invocation:
    """One prepared run: the command, what goes to stdin, and how to read the answer."""

    cmd: List[str]
    stdin: Optional[str]
    parser: str  # "muse" | "result" | "codex" | "plain" (stdout is the answer)


def prepare(cli: AgentCli, cli_path: str, workspace: str, model: str, prompt: str,
            system_prompt: Optional[str] = None) -> Invocation:
    """Builds the headless command for `cli`; may write the prompt into `workspace`."""
    lean = _flag_on(cli.name, "LEAN")
    as_json = _flag_on(cli.name, "JSON")
    system = (system_prompt or "").strip()
    folded = "\n\n".join(x for x in (
        TEXT_ONLY_PREAMBLE, f"<system_instructions>\n{system}\n</system_instructions>" if system else "", prompt) if x)

    if cli.style == "muse":
        prompt_file = os.path.join(workspace, "prompt.txt")
        with open(prompt_file, "w", encoding="utf-8") as f:
            f.write(folded)
        return Invocation(_muse_command(cli, cli_path, prompt_file, workspace, model), None, "muse")

    if cli.style == "codex":
        # `codex exec -` reads the prompt from stdin. read-only is exec's default
        # sandbox and is still named, so a config default cannot widen it.
        cmd = [cli_path, "exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral",
               "--color", "never", "-C", workspace]
        if as_json:
            cmd.append("--json")
        if lean:
            # No config.toml: none of the user's MCP servers start for a text
            # call (this plugin's own among them). Sign-in still comes from CODEX_HOME.
            cmd += ["--ignore-user-config", "--ignore-rules"]
        if model:
            cmd += ["-m", model]
        if _effort(cli):
            cmd += ["-c", f'model_reasoning_effort="{_effort(cli)}"']
        return Invocation(cmd + _extra_args(cli) + ["-"], folded, "codex" if as_json else "plain")

    if cli.style == "agy":
        # Antigravity CLI takes the prompt as the value of -p. A long one goes
        # into a file in the empty workspace and the argument points at it.
        text = folded
        if len(text) > _arg_prompt_limit():
            with open(os.path.join(workspace, PROMPT_FILE_NAME), "w", encoding="utf-8") as f:
                f.write(folded)
            text = READ_FILE_PROMPT
        # agy reads no prompt from a pipe (measured on 1.5.22), so stdin stays closed.
        cmd = [cli_path, "-p", text]
        if as_json:
            cmd += ["--output-format", "json"]
        if lean:
            cmd.append("--disable-slash-commands")
        if model:
            cmd += ["--model", model]
        if _effort(cli):
            cmd += ["--effort", _effort(cli)]
        return Invocation(cmd + _extra_args(cli), None, "result" if as_json else "plain")

    # Claude Code and the CLIs shaped like it (Qoder CLI, CodeBuddy Code):
    # prompt on stdin, `-p` prints the answer and exits.
    flags = _CLAUDE_STYLE[cli.name]
    cmd = [cli_path, "-p", "--no-session-persistence",
           "--max-turns", str(_int_opt(cli.name, "MAX_STEPS", cli.max_steps, 1, 64))]
    if as_json:
        cmd += [flags["output"], "json"]
    if flags["cwd"]:
        cmd += [flags["cwd"], workspace]
    body = prompt
    if lean:
        # No built-in tools, no MCP servers (this plugin's own would otherwise
        # start inside every call), and the pipeline's system prompt in place
        # of the coding agent's.
        cmd += ["--tools", "", "--strict-mcp-config"]
        if cli.name == "claude-code":
            cmd.append("--disable-slash-commands")
        if len(system) <= _ARG_SYSTEM_LIMIT:
            cmd += ["--system-prompt", "\n\n".join(x for x in (TEXT_ONLY_PREAMBLE, system) if x)]
        else:
            cmd += ["--system-prompt", TEXT_ONLY_PREAMBLE]
            body = f"<system_instructions>\n{system}\n</system_instructions>\n\n{prompt}"
    else:
        body = folded
    if model:
        cmd += ["--model", model]
    if _effort(cli):
        cmd += [flags["effort"], _effort(cli)]
    return Invocation(cmd + _extra_args(cli), body, "result" if as_json else "plain")


def _child_env(name: str = "muse") -> Dict[str, str]:
    """The CLI signs in with the user's own account: no key of ours is passed on.

    The vendor's pay-as-you-go key is removed on purpose (for example "An API
    key always takes priority over a browser sign-in" in Muse Code, and Claude
    Code bills ANTHROPIC_API_KEY per token when it is set), unless
    PO_<P>_ALLOW_API_KEY=1, so a stray key can never move a run from the
    subscription to per-token billing. Host-agent mode is switched off for
    anything the child starts, so a call can never start further calls.
    """
    cli = AGENT_CLIS.get(canonical_name(name))
    env = dict(os.environ)
    if _opt(name, "ALLOW_API_KEY").lower() not in ("1", "true", "yes"):
        for key in (cli.key_envs if cli else ()):
            env.pop(key, None)
    env["PO_HOST_AGENT"] = "off"
    env.setdefault("NO_COLOR", "1")
    env.setdefault("TERM", "dumb")
    return env


_ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)")


def parse_output(stdout: str, parser: str = "muse") -> Dict[str, Any]:
    """{"text", "usage", "error"} of one headless run.

    "muse": `--json` output is one event per line (Muse Code 1.4): the final
    answer is the `run.terminal.completed` event's payload.text, streamed
    pieces are `run.output.delta`, token counts are in `run.usage`.
    "codex": JSONL too; the answer is the last `item.completed` whose item is
    an `agent_message`, token counts are on `turn.completed`.
    "result": one JSON object (`claude -p --output-format json` and the CLIs
    shaped like it: `result`; Antigravity CLI: `response`).
    Output that is not in the expected shape (JSON switched off) is the answer itself.
    """
    out = _ANSI.sub("", stdout or "").replace("\r\n", "\n").strip()
    if parser == "plain":
        return {"text": out, "usage": {}, "error": ""}
    if parser == "codex":
        return _parse_codex(out)
    if parser == "result":
        return _parse_result(out)
    events = _events(out)
    if events is None:
        return {"text": out, "usage": {}, "error": ""}
    text, error, deltas, usage = "", "", [], {}
    for ev in events:
        kind = str(ev.get("payload_type") or "")
        payload = ev.get("payload") if isinstance(ev.get("payload"), dict) else {}
        if kind == "run.output.delta":
            deltas.append(str(payload.get("text") or ""))
        elif kind == "run.usage":
            usage = _usage(payload)
        elif kind.startswith("run.terminal."):
            if kind == "run.terminal.completed":
                text = str(payload.get("text") or "")
            else:
                error = f"{kind}: {payload.get('reason') or payload.get('text') or payload.get('terminal') or ''}".strip()
    return {"text": (text or "".join(deltas)).strip(), "usage": usage, "error": error}


def _events(out: str) -> Optional[List[Dict[str, Any]]]:
    """The JSONL events, or None when stdout is not an event stream.

    Every line must be an object with a string payload_type, so a model answer
    that is itself JSON is never mistaken for one.
    """
    lines = [ln for ln in out.splitlines() if ln.strip()]
    if not lines:
        return None
    events = []
    for ln in lines:
        try:
            obj = json.loads(ln)
        except json.JSONDecodeError:
            return None
        if not isinstance(obj, dict) or not isinstance(obj.get("payload_type"), str):
            return None
        events.append(obj)
    return events


def _usage(payload: Dict[str, Any]) -> Dict[str, int]:
    inp = out = cached = 0
    for m in payload.get("models") or []:
        if isinstance(m, dict):
            inp += int(m.get("input_tokens") or 0)
            out += int(m.get("output_tokens") or 0)
            cached += int(m.get("cached_tokens") or 0)
    return {"input_tokens": inp, "output_tokens": out, "cached_tokens": cached}


def _num(value: Any) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


_CODEX_EVENTS = ("thread.started", "turn.started", "turn.completed", "turn.failed", "item.started",
                 "item.updated", "item.completed", "error")


def _parse_codex(out: str) -> Dict[str, Any]:
    """`codex exec --json`: JSONL events; log lines on the same stream are skipped."""
    events = []
    for ln in out.splitlines():
        ln = ln.strip()
        if not ln.startswith("{"):
            continue
        try:
            obj = json.loads(ln)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict) and obj.get("type") in _CODEX_EVENTS:
            events.append(obj)
    if not any(ev["type"] in ("thread.started", "turn.started") for ev in events):
        return {"text": out, "usage": {}, "error": ""}  # --json off: stdout is the answer
    text, error, usage = "", "", {}
    for ev in events:
        kind = ev["type"]
        item = ev.get("item") if isinstance(ev.get("item"), dict) else {}
        if kind == "item.completed" and item.get("type") == "agent_message":
            text = str(item.get("text") or "")
        elif kind == "turn.completed" and isinstance(ev.get("usage"), dict):
            u = ev["usage"]
            usage = {"input_tokens": _num(u.get("input_tokens")), "output_tokens": _num(u.get("output_tokens")),
                     "cached_tokens": _num(u.get("cached_input_tokens"))}
        elif kind == "turn.failed":
            err = ev.get("error") if isinstance(ev.get("error"), dict) else {}
            error = f"turn.failed: {err.get('message') or ''}".strip()
        elif kind == "error":
            error = f"error: {ev.get('message') or ''}".strip()
    return {"text": text.strip(), "usage": usage, "error": "" if text else error}


def _parse_result(out: str) -> Dict[str, Any]:
    """One result object. A `stream-json` run (one object per line) is read from its last result line."""
    obj = None
    try:
        obj = json.loads(out)
    except json.JSONDecodeError:
        for ln in reversed(out.splitlines()):
            try:
                cand = json.loads(ln)
            except json.JSONDecodeError:
                continue
            if isinstance(cand, dict) and cand.get("type") == "result":
                obj = cand
                break
    if isinstance(obj, list):  # some versions print the whole message list
        obj = next((m for m in reversed(obj) if isinstance(m, dict) and m.get("type") == "result"), None)
    # A model answer that is itself JSON must not be taken for the CLI's envelope.
    if not isinstance(obj, dict) or not (
            obj.get("type") == "result" or "is_error" in obj or "conversation_id" in obj
            or ("response" in obj and ("stats" in obj or "usage" in obj or "status" in obj))):
        return {"text": out, "usage": {}, "error": ""}
    text = obj.get("result") if isinstance(obj.get("result"), str) else obj.get("response")
    text = text if isinstance(text, str) else ""
    u = obj.get("usage") if isinstance(obj.get("usage"), dict) else {}
    cached = _num(u.get("cache_read_input_tokens")) + _num(u.get("cache_read_tokens"))
    usage = {
        # Claude Code and agy count cached (and newly cached) input apart from input_tokens.
        "input_tokens": _num(u.get("input_tokens")) + _num(u.get("cache_creation_input_tokens")) + cached,
        "output_tokens": _num(u.get("output_tokens")),
        "cached_tokens": cached,
    } if u else {}
    failed = obj.get("is_error") is True or str(obj.get("status") or "").lower() in ("error", "failed") \
        or bool(obj.get("error"))
    error = ""
    if failed:
        detail = obj.get("error")
        if isinstance(detail, dict):
            detail = detail.get("message") or json.dumps(detail, ensure_ascii=False)
        error = f"{obj.get('subtype') or obj.get('status') or 'error'}: {detail or text or ''}".strip()
        text = ""
    return {"text": text.strip(), "usage": usage, "error": error}


def clean_output(text: str) -> str:
    return parse_output(text)["text"]


_LOGIN_WORDS = ("not logged in", "sign in", "login", "unauthorized", "authentication required",
                "malformed settings", "invalid api key")
_LIMIT_WORDS = ("usage limit", "rate limit", "quota", "limit reached", "/upgrade", "out of credits",
                "insufficient credit", "weekly limit", "5-hour limit")


def run_once(spec_name: str, model: str, prompt: str, system_prompt: Optional[str] = None,
             timeout: Optional[float] = None, usage_out: Optional[Dict[str, int]] = None,
             call_info: Optional[Dict[str, str]] = None) -> str:
    """One headless call; returns the answer text or raises AgentCliError.

    `usage_out`, when given, receives the run's token counts (empty when unknown);
    `call_info` receives the model and effort the call actually used.
    """
    cli = get_cli(spec_name)
    cli_path = find_cli(cli.name)
    if not cli_path:
        raise AgentCliError(_not_installed(cli.name), fatal=True)
    binary = cli.binaries[0]
    limit = float(timeout or _int_opt(cli.name, "TIMEOUT", 1800, 30, 6 * 3600))
    # The agent panel (tools/agent_panel.py, or the live workbench) can pause new
    # calls and change the model or effort of a run that is already going. The
    # CLI's concurrency slot is taken first and the pause checked again once it
    # is held, so calls queued behind the limit also wait, pick up a model
    # switched meanwhile, and are timed from their own start.
    task = agent_control.current_task()
    slot = _slot(cli.name)
    while True:
        agent_control.wait_while_paused(cli.name, task)
        slot.acquire()
        if not agent_control.is_paused():
            break
        slot.release()
    usage: Dict[str, int] = {}
    try:
        override = agent_control.agent_override(cli.name)  # one reading for the whole call
        model = override["model"] or model
        effort = _resolve_effort(cli, override["effort"])
        if call_info is not None:
            call_info.update(model=model, effort=effort)
        _note_override(cli, override, model, effort)
        _call_local.pinned = (cli.name, effort)
        call_id = agent_control.call_started(cli.name, model, effort, task, len(prompt) + len(system_prompt or ""))
        started = time.time()
        ok, error = False, ""
        try:
            answer = _run_prepared(cli, cli_path, binary, limit, model, prompt, system_prompt, usage)
            ok = True
        except AgentCliError as e:
            error = e.log_message
            raise
        except BaseException as e:  # Ctrl+C too, so the panel does not show the call as still running
            error = f"{type(e).__name__}: {e}"
            raise
        finally:
            agent_control.call_finished(call_id, ok, time.time() - started, usage, error)
    finally:
        _call_local.pinned = None
        slot.release()
    if usage_out is not None:
        usage_out.update(usage)
    return answer


def _run_prepared(cli: AgentCli, cli_path: str, binary: str, limit: float, model: str, prompt: str,
                  system_prompt: Optional[str], usage_out: Dict[str, int]) -> str:
    """Runs one prepared call; the caller holds the CLI's concurrency slot."""
    workspace = tempfile.mkdtemp(prefix=f"po-{cli.name}-")
    try:
        call = prepare(cli, cli_path, workspace, model, prompt, system_prompt)
        try:
            feed = {"input": call.stdin} if call.stdin is not None else {"stdin": subprocess.DEVNULL}
            proc = subprocess.run(call.cmd, cwd=workspace, env=_child_env(cli.name), capture_output=True,
                                  text=True, encoding="utf-8", errors="replace", timeout=limit, **feed)
        except subprocess.TimeoutExpired:
            p = env_prefix(cli.name)
            raise AgentCliError(f"`{binary}` gave no answer within {int(limit)} s "
                                f"(raise PO_{p}_TIMEOUT or lower PO_{p}_REASONING_EFFORT).")
        except OSError as e:
            raise AgentCliError(f"`{binary}` could not start: {e}", fatal=True)
    finally:
        shutil.rmtree(workspace, ignore_errors=True)

    parsed = parse_output(proc.stdout, call.parser)
    answer = parsed["text"]
    usage_out.update(parsed["usage"])
    err = (proc.stderr or "").strip()
    if proc.returncode != 0 or (parsed["error"] and not answer):
        tail = " ".join(x for x in (parsed["error"], err[-600:] or answer[-600:]) if x)
        low = tail.lower()
        limited = any(k in low for k in _LIMIT_WORDS)
        fatal = not limited and ((cli.style == "muse" and proc.returncode == 2) or any(k in low for k in _LOGIN_WORDS))
        hint = ""
        if limited:
            hint = f"（{cli.label} 的订阅额度已用完或被限速：等额度恢复后重试或升级套餐，可用 po_projects(resume_run) 从已完成阶段续跑。）"
        elif fatal and not (cli.style == "muse" and proc.returncode == 2):
            hint = f"（请在终端运行一次 `{binary}` 完成登录。）"
        # The activity log keeps no answer text: only the CLI's own error output.
        logged = " ".join(x for x in (parsed["error"], err[-600:]) if x) or "(nothing on stderr)"
        raise AgentCliError(f"`{binary}` exited with {proc.returncode}: {tail}{hint}", fatal=fatal,
                            log_message=f"`{binary}` exited with {proc.returncode}: {logged}{hint}")
    if not answer:
        raise AgentCliError(f"`{binary}` returned an empty answer. {err[-300:]}".strip())
    return answer


def call_agent_cli(
    prompt: str,
    model_name: str,
    spec_name: str = "muse",
    max_retries: int = 3,
    base_interval_sec: int = 5,
    result_parsing_func: Optional[Callable] = None,
    check_parsed_response_not_none: bool = True,
    system_prompt: Optional[str] = None,
) -> Dict[str, Any]:
    """Same contract as the SDK callers: {"raw_response", "parsed_response"}."""
    label = model_name or "default"
    raw_response = None
    parsed_response = None
    for attempt in range(max_retries):
        try:
            usage: Dict[str, int] = {}
            info: Dict[str, str] = {}
            try:
                raw_response = run_once(spec_name, model_name, prompt, system_prompt, usage_out=usage,
                                        call_info=info)
            except Exception:
                # Booked under the model this attempt used (the agent panel may have switched it).
                label = info.get("model") or model_name or "default"
                usage_tracker.record_error(spec_name, label)
                raise
            label = info.get("model") or model_name or "default"
            # Token counts come from the run.usage event; without --json they
            # are estimated (~4 characters per token) so the call still counts.
            usage_tracker.record(spec_name, label,
                                 input_tokens=usage.get("input_tokens") or len(prompt) // 4,
                                 output_tokens=usage.get("output_tokens") or len(raw_response) // 4)
            parsed_response = result_parsing_func(raw_response) if result_parsing_func else raw_response
            if check_parsed_response_not_none:
                assert parsed_response is not None, (
                    f"Parsed response is None, Here is the raw response:\n{raw_response}")
            return {"raw_response": raw_response, "parsed_response": parsed_response}
        except Exception as e:
            print(f"Warning: {spec_name} CLI call (model={label}) failed on attempt "
                  f"{attempt + 1} of {max_retries}. Error: {e}")
            if isinstance(e, AgentCliError) and e.fatal:
                raise
            if attempt + 1 == max_retries:
                print(f"Error: All {max_retries} retry attempts failed.")
                raise
            time.sleep(base_interval_sec * (2 ** attempt))
    return {"raw_response": raw_response, "parsed_response": parsed_response}
