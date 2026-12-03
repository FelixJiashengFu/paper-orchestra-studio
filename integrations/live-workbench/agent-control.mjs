// Subscription-mode model control for the live workbench.
//
// The pipeline (paper-orchestra/utils/agent_control.py) and this workbench share two
// small files, so a model or effort chosen here applies to the very next model call of
// a run that is already going, and every call shows up here as it starts and ends:
//
//   control file   <state dir>/agent_control.json    written here, read by the pipeline before every call
//   activity log   <state dir>/agent_activity.jsonl  appended by the pipeline (one line per start / end)
//
// <state dir> is PO_AGENT_STATE_DIR (environment first, then paper-orchestra/.env), else
// ~/.paper-orchestra. Both files hold settings and call metadata only: never a prompt,
// an answer or a credential. Nothing here changes a CLI's own global settings, and
// nothing here talks to a vendor: listing models runs the CLI's own `models` command.

import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { access, mkdir, open, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export const CONTROL_NAME = "agent_control.json";
export const ACTIVITY_NAME = "agent_activity.jsonl";

// Keep in step with AGENT_CLIS / AUTO_ORDER in paper-orchestra/utils/agent_cli_utils.py
// (tests/test_agent_panel.py checks that the two tables agree).
export const AGENTS = [
  { name: "claude-code", label: "Claude Code", binaries: ["claude"], aliases: ["claude", "claudecode", "claude-cli", "cc"], efforts: ["low", "medium", "high", "xhigh", "max"] },
  { name: "codex", label: "OpenAI Codex CLI", binaries: ["codex"], aliases: ["chatgpt", "codex-cli", "openai-codex"], efforts: ["none", "minimal", "low", "medium", "high", "xhigh"] },
  { name: "antigravity", label: "Google Antigravity CLI", binaries: ["agy"], aliases: ["agy", "gemini-cli", "google-antigravity"], efforts: ["low", "medium", "high", "xhigh", "max"] },
  { name: "qoder", label: "Qoder CLI", binaries: ["qodercli", "qoder"], aliases: ["qodercli", "qoder-cli"], efforts: ["low", "medium", "high"] },
  { name: "codebuddy", label: "CodeBuddy Code (WorkBuddy)", binaries: ["codebuddy", "cbc"], aliases: ["workbuddy", "cbc", "codebuddy-code", "workbuddy-code"], efforts: ["minimal", "low", "medium", "high", "xhigh", "max"] },
  { name: "muse", label: "Muse Code", binaries: ["muse"], aliases: ["meta", "muse-code", "musecode"], efforts: ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"] }
];
const AGENT_BY_NAME = new Map(AGENTS.map((agent) => [agent.name, agent]));

// CLIs that print their model list without a model call, and names offered for the others.
const MODEL_LIST_ARGS = { antigravity: ["models"] };
const MODEL_HINTS = { "claude-code": ["opus", "sonnet", "haiku"] };
const HOST_AGENT_OFF = new Set(["", "0", "off", "none", "no", "false"]);
const MAX_MODEL_LENGTH = 120;
// Same rule as MODEL_ID_RE in agent_control.py: one plain word, nothing a shell treats specially.
export const MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,119}$/;
const STALE_AFTER_SECONDS = 7200;
const MAX_ACTIVITY_BYTES = 4 * 1024 * 1024; // the pipeline trims the log to half beyond this

const HERE = dirname(fileURLToPath(import.meta.url));

// ------------------------------------------------------------------ environment

/** The paper-orchestra backend folder (holds .env), or "" when this workbench runs on its own. */
export function backendDir(env = process.env) {
  const explicit = (env.PAPER_ORCHESTRA_BACKEND_DIR || "").trim();
  return explicit ? resolve(expandHome(explicit)) : resolve(HERE, "..", "..", "paper-orchestra");
}

function expandHome(path) {
  return path === "~" || path.startsWith("~/") || path.startsWith("~\\") ? join(homedir(), path.slice(1)) : path;
}

const DOTENV_KEY = /^(PO_HOST_AGENT|PO_HOST_AGENT_STRICT|PO_AGENT_STATE_DIR|PO_AGENT_REASONING_EFFORT|PO_[A-Z_]+_REASONING_EFFORT|[A-Z_]+_DEFAULT_MODEL|[A-Z_]+_CLI)$/;
let dotenvCache = { path: "", mtime: -1, values: {} };

/**
 * The few non-secret settings this page needs from paper-orchestra/.env. Like python-dotenv
 * in the pipeline, a variable already set in the environment wins. Other lines (API keys
 * and the like) are skipped without being kept.
 */
async function dotenvValues(env) {
  const path = join(backendDir(env), ".env");
  let info;
  try {
    info = await stat(path);
  } catch {
    return {};
  }
  if (dotenvCache.path === path && dotenvCache.mtime === info.mtimeMs) return dotenvCache.values;
  const values = {};
  try {
    const text = await readFile(path, "utf8");
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim().replace(/^export\s+/, "");
      const eq = line.indexOf("=");
      if (!line || line.startsWith("#") || eq < 1) continue;
      const key = line.slice(0, eq).trim();
      if (!DOTENV_KEY.test(key)) continue;
      let value = line.slice(eq + 1).trim();
      const quoted = value.match(/^(['"])(.*)\1$/);
      if (quoted) value = quoted[2];
      else value = value.replace(/\s+#.*$/, "");
      values[key] = value;
    }
  } catch {
    return {};
  }
  dotenvCache = { path, mtime: info.mtimeMs, values };
  return values;
}

/** process.env with the .env settings above underneath it. */
export async function effectiveEnv(env = process.env) {
  return { ...(await dotenvValues(env)), ...env };
}

export function envPrefix(name) {
  return name.replace(/[^A-Za-z0-9]/g, "_").toUpperCase();
}

export function canonicalName(name) {
  const key = String(name || "").trim().toLowerCase().replace(/_/g, "-");
  if (AGENT_BY_NAME.has(key)) return key;
  return AGENTS.find((agent) => agent.aliases.includes(key))?.name || "";
}

/** The agent PO_HOST_AGENT names ("" when subscription mode is off; "auto" is resolved by the pipeline). */
export function hostAgentSetting(env) {
  const value = String(env.PO_HOST_AGENT || "").trim().toLowerCase();
  if (HOST_AGENT_OFF.has(value)) return "";
  if (value === "auto") return "auto";
  return canonicalName(value) || value;
}

// ------------------------------------------------------------------ state folder and files

export function stateDir(env = process.env) {
  const folder = String(env.PO_AGENT_STATE_DIR || "").trim() || join(homedir(), ".paper-orchestra");
  return resolve(expandHome(folder));
}

export const controlPath = (env) => join(stateDir(env), CONTROL_NAME);
export const activityPath = (env) => join(stateDir(env), ACTIVITY_NAME);

/** The control file, with its types checked: a bad or half-written file means no override. */
export async function readControl(env) {
  let data;
  try {
    data = JSON.parse(await readFile(controlPath(env), "utf8"));
  } catch {
    return { paused: false, agents: {}, updated: "" };
  }
  return normalizeControl(data);
}

export function normalizeControl(data) {
  const out = { paused: false, agents: {}, updated: "" };
  if (!data || typeof data !== "object" || Array.isArray(data)) return out;
  out.paused = data.paused === true;
  out.updated = typeof data.updated === "string" ? data.updated : "";
  const agents = data.agents && typeof data.agents === "object" && !Array.isArray(data.agents) ? data.agents : {};
  for (const [name, cfg] of Object.entries(agents)) {
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) continue;
    const entry = {
      model: typeof cfg.model === "string" ? cfg.model.trim().slice(0, MAX_MODEL_LENGTH) : "",
      effort: typeof cfg.effort === "string" ? cfg.effort.trim().slice(0, MAX_MODEL_LENGTH) : ""
    };
    if (entry.model || entry.effort) out.agents[String(name).slice(0, 40)] = entry;
  }
  return out;
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Atomically replaces the control file (same shape as agent_control.write_control). */
export async function writeControl(data, env) {
  const clean = normalizeControl({ ...data, updated: "" });
  clean.updated = nowIso();
  await mkdir(stateDir(env), { recursive: true });
  const path = controlPath(env);
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(clean, null, 2), "utf8");
  // On Windows the rename is refused while a reader has the file open; that lasts milliseconds.
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(tmp, path);
      return clean;
    } catch (error) {
      if (attempt >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) {
        await unlink(tmp).catch(() => {});
        throw error;
      }
      await delay(25 + attempt * 10);
    }
  }
}

let writeChain = Promise.resolve();

/** Runs read-change-write steps one at a time, so two requests at once lose nothing. */
function serialized(task) {
  const run = writeChain.then(task, task);
  writeChain = run.catch(() => {});
  return run;
}

/**
 * Applies one change from the page: {paused} and/or {agent, model, effort}.
 * Throws an Error with a message for the user when a value is not acceptable.
 */
export function applyChange(body, env) {
  return serialized(() => applyChangeNow(body, env));
}

async function applyChangeNow(body, env) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("请求内容不对。");
  const current = await readControl(env);
  const next = { paused: current.paused, agents: { ...current.agents } };
  if ("paused" in body) {
    if (typeof body.paused !== "boolean") throw new Error("paused 只能是 true 或 false。");
    next.paused = body.paused;
  }
  if (body.agent !== undefined && body.agent !== "") {
    const agent = AGENT_BY_NAME.get(String(body.agent));
    if (!agent) throw new Error(`不认识的命令行：${String(body.agent).slice(0, 40)}`);
    const model = typeof body.model === "string" ? body.model.trim() : "";
    const effort = typeof body.effort === "string" ? body.effort.trim().toLowerCase() : "";
    if (body.model !== undefined && body.model !== null && typeof body.model !== "string") throw new Error("模型名必须是文字。");
    if (effort && !agent.efforts.includes(effort)) {
      throw new Error(`${agent.label} 不支持挡位 ${effort}（可选：${agent.efforts.join("、") || "无"}）。`);
    }
    if (model && !MODEL_ID_RE.test(model)) {
      throw new Error("模型名是一个词：字母、数字和 . _ : / @ + -，以字母或数字开头，最多 120 个字符。");
    }
    if (model || effort) next.agents[agent.name] = { model, effort };
    else delete next.agents[agent.name];
  }
  return writeControl(next, env);
}

// ------------------------------------------------------------------ activity log

/** Events from the end of the activity log (the newest `limitBytes`). */
export async function readEvents(env, limitBytes = MAX_ACTIVITY_BYTES) {
  let handle;
  try {
    handle = await open(activityPath(env), "r");
    const { size } = await handle.stat();
    const start = Math.max(0, size - limitBytes);
    const buffer = Buffer.alloc(size - start);
    if (buffer.length) await handle.read(buffer, 0, buffer.length, start);
    let text = buffer.toString("utf8");
    if (start > 0) text = text.slice(text.indexOf("\n") + 1); // drop the partial first line
    const events = [];
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        const event = JSON.parse(line);
        if (event && typeof event === "object" && !Array.isArray(event)) events.push(event);
      } catch {
        // a line being written right now, or a bad one: skip it
      }
    }
    return events;
  } catch {
    return [];
  } finally {
    await handle?.close();
  }
}

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Whether a process with this id still runs (true when that cannot be told). Works on Windows too. */
export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0); // signal 0 only checks
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

/**
 * Calls (start and end joined), the ones still running, and totals since `since` (epoch seconds).
 * A call whose process is gone without an end line (killed, window closed) is "lost", as is one
 * older than `staleAfter` whose process cannot be checked.
 */
export function summarize(events, since = 0, now = Date.now() / 1000, staleAfter = STALE_AFTER_SECONDS, alive = pidAlive) {
  const calls = new Map();
  const paused = new Map();
  const checked = new Map();
  const gone = (pid) => {
    const id = Math.trunc(num(pid));
    if (!checked.has(id)) checked.set(id, !alive(id));
    return checked.get(id);
  };
  for (const event of events) {
    const t = num(event.t);
    if (t < since) continue;
    const kind = event.event;
    if (kind === "start" && event.id) {
      calls.set(String(event.id), { ...event, status: "running" });
    } else if (kind === "end" && calls.has(String(event.id))) {
      const call = calls.get(String(event.id));
      for (const key of ["ok", "secs", "input_tokens", "output_tokens", "cached_tokens", "error"]) call[key] = event[key];
      call.status = event.ok ? "ok" : "error";
      call.t_end = t;
    } else if (kind === "paused") {
      paused.set(`${num(event.pid)}/${event.wait ?? ""}`, event);
    } else if (kind === "resumed") {
      paused.delete(`${num(event.pid)}/${event.wait ?? ""}`);
    }
  }
  const list = [...calls.values()];
  for (const call of list) {
    if (call.status === "running" && (gone(call.pid) || now - num(call.t) > staleAfter)) call.status = "lost"; // ended without an end line
  }
  const done = list.filter((call) => call.status === "ok" || call.status === "error");
  const totals = {
    calls: done.length,
    errors: done.filter((call) => call.status === "error").length,
    input_tokens: done.reduce((sum, call) => sum + num(call.input_tokens), 0),
    output_tokens: done.reduce((sum, call) => sum + num(call.output_tokens), 0),
    cached_tokens: done.reduce((sum, call) => sum + num(call.cached_tokens), 0),
    seconds: Math.round(done.reduce((sum, call) => sum + num(call.secs), 0) * 10) / 10
  };
  const byTask = {};
  for (const call of done) {
    const row = (byTask[call.task || "?"] ||= { calls: 0, seconds: 0, input_tokens: 0, output_tokens: 0 });
    row.calls += 1;
    row.seconds = Math.round((row.seconds + num(call.secs)) * 10) / 10;
    row.input_tokens += num(call.input_tokens);
    row.output_tokens += num(call.output_tokens);
  }
  return {
    running: list.filter((call) => call.status === "running"),
    recent: list.slice(-60).reverse(),
    totals,
    by_task: byTask,
    paused_waiting: [...paused.values()].filter((event) => !gone(event.pid))
  };
}

// ------------------------------------------------------------------ installed CLIs and their models

function installDirs(env) {
  const home = homedir();
  const dirs = [join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", join(home, ".npm-global", "bin"),
    join(home, ".bun", "bin"), join(home, ".claude", "local"), join(home, ".codex", "bin"), join(home, ".gemini", "bin")];
  if ((env.APPDATA || "").trim()) dirs.push(join(env.APPDATA.trim(), "npm"));
  return dirs;
}

async function isExecutable(path) {
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    if (platform() === "win32") return true;
    await access(path, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Path of an agent CLI, found the way agent_cli_utils.find_cli finds it, or "". */
export async function findCli(name, env) {
  const agent = AGENT_BY_NAME.get(name);
  if (!agent) return "";
  const explicit = String(env[`${envPrefix(name)}_CLI`] || "").trim();
  if (explicit) return (await isExecutable(expandHome(explicit))) ? expandHome(explicit) : "";
  const windows = platform() === "win32";
  const exts = windows ? ["", ...String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").toLowerCase().split(";").filter(Boolean)] : [""];
  const pathDirs = String(env.PATH || env.Path || "").split(delimiter).filter(Boolean);
  for (const binary of agent.binaries) {
    for (const folder of pathDirs) {
      for (const ext of exts) {
        const candidate = join(folder, binary + ext);
        if ((!windows || ext) && (await isExecutable(candidate))) return candidate;
      }
    }
  }
  for (const binary of agent.binaries) {
    for (const folder of installDirs(env)) {
      for (const candidate of [join(folder, binary), join(folder, `${binary}.exe`), join(folder, `${binary}.cmd`)]) {
        if (await isExecutable(candidate)) return candidate;
      }
    }
  }
  return "";
}

let installedCache = { at: 0, key: "", value: {} };

async function installedPaths(env) {
  const key = `${env.PATH || env.Path || ""}|${AGENTS.map((agent) => env[`${envPrefix(agent.name)}_CLI`] || "").join("|")}`;
  if (installedCache.key === key && Date.now() - installedCache.at < 30_000) return installedCache.value;
  const value = {};
  for (const agent of AGENTS) value[agent.name] = await findCli(agent.name, env);
  installedCache = { at: Date.now(), key, value };
  return value;
}

/** Model ids in a CLI's model listing: the first token of each line that looks like one. */
export function parseModelList(text) {
  const out = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const words = line.trim().replace(/^[*•\->|]+/, "").trim().split(/\s+/);
    const token = (words[0] || "").replace(/^[,;|]+|[,;|]+$/g, "");
    if (!token || token.endsWith(":") || ["model", "models", "id", "name", "available"].includes(token.toLowerCase())) continue;
    if (/^[A-Za-z0-9._/-]+$/.test(token) && /[A-Za-z]/.test(token) && /[-._]/.test(token) && !out.includes(token)) out.push(token);
  }
  return out;
}

function runCli(path, args, timeoutMs) {
  return new Promise((resolvePromise) => {
    let command = path;
    let commandArgs = args;
    const options = { stdio: ["ignore", "pipe", "pipe"], windowsHide: true };
    if (platform() === "win32" && /\.(cmd|bat)$/i.test(path)) {
      // Node refuses to start .cmd/.bat files directly; quote the path for cmd.exe.
      command = process.env.ComSpec || "cmd.exe";
      commandArgs = ["/d", "/s", "/c", `"${path}" ${args.join(" ")}`];
      options.windowsVerbatimArguments = true;
    }
    let child;
    try {
      child = spawn(command, commandArgs, options);
    } catch (error) {
      resolvePromise({ code: -1, stdout: "", stderr: error.message });
      return;
    }
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      stderr += "\n超时：命令 60 秒没有返回";
      child.kill();
    }, timeoutMs);
    child.stdout.on("data", (chunk) => { if (stdout.length < 200_000) stdout += chunk; });
    child.stderr.on("data", (chunk) => { if (stderr.length < 20_000) stderr += chunk; });
    child.on("error", (error) => { clearTimeout(timer); resolvePromise({ code: -1, stdout, stderr: error.message }); });
    child.on("close", (code) => { clearTimeout(timer); resolvePromise({ code, stdout, stderr }); });
  });
}

const modelsCache = new Map();
const modelsRunning = new Map();

/** {models, listed, error} for one CLI; cached until `refresh`. Requests during a read share that run. */
export async function listModels(name, { refresh = false, env = process.env } = {}) {
  if (!AGENT_BY_NAME.has(name)) throw new Error("不认识的命令行。");
  if (!refresh && modelsCache.has(name)) return modelsCache.get(name);
  if (modelsRunning.has(name)) return modelsRunning.get(name);
  const run = readModels(name, env).finally(() => modelsRunning.delete(name));
  modelsRunning.set(name, run);
  return run;
}

async function readModels(name, env) {
  const merged = await effectiveEnv(env);
  let result = { models: [...(MODEL_HINTS[name] || [])], listed: false, error: "" };
  const args = MODEL_LIST_ARGS[name];
  const path = args ? await findCli(name, merged) : "";
  if (args && path) {
    const run = await runCli(path, args, 60_000);
    const models = parseModelList(run.stdout);
    if (run.code === 0 && models.length) result = { models, listed: true, error: "" };
    else result.error = (run.stderr || run.stdout || "").trim().slice(-300) || "没有列出任何模型";
  } else if (args) {
    result.error = "这台电脑上没找到这个命令行";
  }
  modelsCache.set(name, result);
  return result;
}

// ------------------------------------------------------------------ what the page shows

/** utf16le / utf16be / utf8 from a BOM or the NUL bytes (Windows PowerShell 5.1 writes `>` and Tee-Object as UTF-16LE). */
export function logEncoding(head) {
  if (head.length >= 2 && head[0] === 0xff && head[1] === 0xfe) return "utf16le";
  if (head.length >= 2 && head[0] === 0xfe && head[1] === 0xff) return "utf16be";
  if (head.length >= 8) {
    let odd = 0;
    let even = 0;
    for (let i = 0; i < head.length; i += 1) if (head[i] === 0) (i % 2 ? odd++ : even++);
    if (odd > head.length / 4) return "utf16le";
    if (even > head.length / 4) return "utf16be";
  }
  return "utf8";
}

export async function tail(path, maxBytes = 24_000) {
  let handle;
  try {
    handle = await open(path, "r");
    const { size } = await handle.stat();
    const head = Buffer.alloc(Math.min(512, size));
    if (head.length) await handle.read(head, 0, head.length, 0);
    const encoding = logEncoding(head);
    let start = Math.max(0, size - maxBytes);
    if (encoding !== "utf8") start -= start % 2; // whole UTF-16 code units
    const buffer = Buffer.alloc(size - start);
    if (buffer.length) await handle.read(buffer, 0, buffer.length, start);
    let text;
    if (encoding === "utf16be") {
      const swapped = Buffer.from(buffer);
      swapped.swap16();
      text = swapped.toString("utf16le");
    } else {
      text = buffer.toString(encoding);
    }
    text = text.replace(/^\ufeff/, "");
    if (start > 0) text = text.slice(text.indexOf("\n") + 1);
    return text;
  } catch {
    return "";
  } finally {
    await handle?.close();
  }
}

/** Everything the 订阅模型 page needs, in one answer. */
export async function agentState({ since = 0, runLog = "", env = process.env } = {}) {
  const merged = await effectiveEnv(env);
  const control = await readControl(merged);
  const installed = await installedPaths(merged);
  const agents = AGENTS.map((agent) => {
    const prefix = envPrefix(agent.name);
    return {
      name: agent.name,
      label: agent.label,
      binary: agent.binaries[0],
      installed: Boolean(installed[agent.name]),
      efforts: agent.efforts,
      override: control.agents[agent.name] || { model: "", effort: "" },
      // What a call uses when nothing is set here (.env / environment).
      env_model: String(merged[`${prefix}_DEFAULT_MODEL`] || "").trim(),
      env_effort: String(merged[`PO_${prefix}_REASONING_EFFORT`] || merged.PO_AGENT_REASONING_EFFORT || "").trim().toLowerCase()
    };
  });
  const summary = summarize(await readEvents(merged), since);
  if (!control.paused) summary.paused_waiting = []; // a wait whose process died before 继续 is over too
  return {
    now: Date.now() / 1000,
    host_agent: hostAgentSetting(merged),
    paused: control.paused,
    control_updated: control.updated,
    agents,
    control_path: controlPath(merged),
    activity_path: activityPath(merged),
    log_path: runLog,
    log_tail: runLog ? await tail(runLog) : "",
    ...summary
  };
}

/** applyChange with .env taken into account (so PO_AGENT_STATE_DIR there is honoured). */
export async function applyAgentChange(body, env = process.env) {
  return applyChange(body, await effectiveEnv(env));
}
