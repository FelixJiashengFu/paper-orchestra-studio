// Pure helper logic for the DeepSeek Harness (DSH) PaperOrchestra Studio plugin.
// Kept dependency-free (Node built-ins only) so it runs in unit tests and platform
// verification without requiring @deepseek-ai/* packages.

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join, posix, sep, win32 } from "node:path";
import { createInterface } from "node:readline";

export const PLUGIN_ID = "dsh-paper-orchestra-studio";
export const PYTHON_SERVER_NAME = "paper_orchestra";
export const BRIDGE_SERVER_NAME = "paper_orchestra_bridge";
export const BUNDLED_SKILL_RANK = 600;
export const ALLOWED_UI_RPC_METHODS = new Set([
  "tools/call",
  "tools/list",
  "resources/read",
  "resources/list",
  "prompts/list",
  "ping",
]);

export const DEFAULT_CONFIG = Object.freeze({
  python: "auto",
  node: "auto",
  toolLoading: "on-demand",
  enableDesktopBridge: true,
  enableSkills: true,
  enableSidebarPanel: true,
  toolCallTimeoutMinutes: 15,
  startupTimeoutSeconds: 30,
  repoDir: "",
  pluginDataDir: "",
  outputRoot: "",
  studioApp: "",
  studioDataDir: "",
  hostAgent: "",
});

const SECRET_ENV_RE = /KEY|PASSWORD|SECRET|TOKEN/i;
const MAX_STARTUP_TIMEOUT_MS = 2_147_483_647;

function pathApi(platform = process.platform) {
  return platform === "win32" ? win32 : posix;
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "";
}

function compareVersionDesc(a, b) {
  const pa = a.split(".").map((part) => Number.parseInt(part, 10));
  const pb = b.split(".").map((part) => Number.parseInt(part, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = Number.isFinite(pa[i]) ? pa[i] : -1;
    const nb = Number.isFinite(pb[i]) ? pb[i] : -1;
    if (na !== nb) return nb - na;
  }
  return b.localeCompare(a);
}

/**
 * Expand a leading `~` segment to the provided home directory.
 */
export function expandHome(value, home = homedir(), platform = process.platform) {
  const trimmed = nonEmpty(value);
  if (!trimmed) return "";
  if (trimmed === "~") return home;
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return pathApi(platform).join(home, trimmed.slice(2));
  }
  return trimmed;
}

function findInPath(names, env = process.env, platform = process.platform, exists = existsSync) {
  const p = pathApi(platform);
  const sep = platform === "win32" ? ";" : ":";
  const rawPath = env.PATH ?? env.Path ?? "";
  const dirs = String(rawPath).split(sep).filter(Boolean);
  for (const dir of dirs) {
    for (const exe of names) {
      const candidate = p.join(dir, exe);
      if (exists(candidate)) return candidate;
    }
  }
  return "";
}

/**
 * Resolve the Python interpreter used to launch paper_orchestra_mcp.py.
 * Probes explicit overrides, shared plugin venv, PATH, and GUI app fallback locations.
 */
export function resolvePython(
  configured,
  { env = process.env, platform = process.platform, home = homedir(), exists = existsSync, readdir = readdirSync } = {},
) {
  const raw = nonEmpty(configured);
  if (raw === "python3" || raw === "python") return raw;
  if (raw && raw !== "auto") return expandHome(raw, home, platform);

  const envPy = nonEmpty(env.PAPER_ORCHESTRA_PYTHON);
  if (envPy) {
    const expanded = expandHome(envPy, home, platform);
    if (exists(expanded)) return expanded;
  }

  const sharedVenv =
    platform === "win32"
      ? win32.join(nonEmpty(env.LOCALAPPDATA) || win32.join(home, "AppData", "Local"), "paper-orchestra-studio-plugin", ".venv", "Scripts", "python.exe")
      : posix.join(home, ".local", "share", "paper-orchestra-studio-plugin", ".venv", "bin", "python");
  if (exists(sharedVenv)) return sharedVenv;

  const fromPath = findInPath(platform === "win32" ? ["python.exe", "python3.exe"] : ["python3"], env, platform, exists);
  if (fromPath) return fromPath;

  if (platform === "darwin") {
    const frameworkCurrent = "/Library/Frameworks/Python.framework/Versions/Current/bin/python3";
    if (exists(frameworkCurrent)) return frameworkCurrent;

    try {
      const versionsDir = "/Library/Frameworks/Python.framework/Versions";
      const versions = readdir(versionsDir)
        .filter((entry) => entry && entry !== "Current")
        .sort(compareVersionDesc);
      for (const ver of versions) {
        const candidate = posix.join(versionsDir, ver, "bin", "python3");
        if (exists(candidate)) return candidate;
      }
    } catch {
      // Ignore missing framework directory.
    }

    const macCandidates = [
      "/opt/homebrew/bin/python3",
      "/usr/local/bin/python3",
      "/opt/anaconda3/bin/python3",
      posix.join(home, "miniconda3", "bin", "python3"),
      posix.join(home, "anaconda3", "bin", "python3"),
      posix.join(home, ".local", "bin", "python3"),
      "/usr/bin/python3",
    ];
    for (const candidate of macCandidates) {
      if (exists(candidate)) return candidate;
    }
  } else if (platform === "win32") {
    const localAppData = nonEmpty(env.LOCALAPPDATA) || win32.join(home, "AppData", "Local");
    const wingetCandidate = win32.join(localAppData, "Microsoft", "WinGet", "Links", "python.exe");
    if (exists(wingetCandidate)) return wingetCandidate;

    for (const baseDir of [win32.join(localAppData, "Programs", "Python"), nonEmpty(env.ProgramFiles) || "C:\\Program Files"]) {
      try {
        const dirs = readdir(baseDir)
          .filter((entry) => /^Python3\d*/i.test(entry))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
        for (const dir of dirs) {
          const candidate = win32.join(baseDir, dir, "python.exe");
          if (exists(candidate)) return candidate;
        }
      } catch {
        // Ignore missing Python parent directory.
      }
    }
  } else {
    for (const candidate of ["/usr/local/bin/python3", "/usr/bin/python3", posix.join(home, ".local", "bin", "python3")]) {
      if (exists(candidate)) return candidate;
    }
  }

  return platform === "win32" ? "python" : "python3";
}

/**
 * Resolve the Node.js binary used to launch the optional Studio desktop bridge.
 * Never falls back to process.execPath because inside Electron that points to Electron itself.
 */
export function resolveNode(
  configured,
  { env = process.env, platform = process.platform, home = homedir(), exists = existsSync } = {},
) {
  const raw = nonEmpty(configured);
  if (raw === "node") return "node";
  if (raw && raw !== "auto") return expandHome(raw, home, platform);

  const fromPath = findInPath(platform === "win32" ? ["node.exe"] : ["node"], env, platform, exists);
  if (fromPath) return fromPath;

  const candidates =
    platform === "darwin"
      ? [
          "/opt/homebrew/bin/node",
          "/usr/local/bin/node",
          posix.join(home, ".volta", "bin", "node"),
          posix.join(home, ".asdf", "shims", "node"),
          posix.join(home, ".local", "bin", "node"),
        ]
      : platform === "win32"
        ? [
            win32.join(nonEmpty(env.ProgramFiles) || "C:\\Program Files", "nodejs", "node.exe"),
            win32.join(nonEmpty(env.LOCALAPPDATA) || win32.join(home, "AppData", "Local"), "Programs", "nodejs", "node.exe"),
          ]
        : [
            "/usr/local/bin/node",
            "/usr/bin/node",
            posix.join(home, ".volta", "bin", "node"),
            posix.join(home, ".local", "bin", "node"),
          ];

  for (const candidate of candidates) {
    if (exists(candidate)) return candidate;
  }
  return "node";
}

/**
 * Default plugin data directory shared across PaperOrchestra Studio host plugins.
 */
export function defaultPluginDataDir(env = process.env, platform = process.platform, home = homedir()) {
  if (platform === "win32") {
    const localAppData = nonEmpty(env.LOCALAPPDATA) || win32.join(home, "AppData", "Local");
    return win32.join(localAppData, "paper-orchestra-studio-plugin", "data");
  }
  return posix.join(home, ".local", "share", "paper-orchestra-studio-plugin", "data");
}

/**
 * Build the child environment for paper_orchestra_mcp.py.
 */
export function buildPythonEnv(config, baseEnv = process.env, platform = process.platform, home = homedir()) {
  const cfg = { ...DEFAULT_CONFIG, ...(config ?? {}) };
  const env = { PYTHONUTF8: "1" };

  for (const [key, rawVal] of Object.entries(baseEnv ?? {})) {
    if (!key.startsWith("PAPER_ORCHESTRA_") && !key.startsWith("PO_")) continue;
    if (key === "PO_HOST_AGENT" || key === "PO_HOST_AGENT_STRICT") continue;
    if (SECRET_ENV_RE.test(key)) continue;
    const val = nonEmpty(rawVal);
    if (val) env[key] = val;
  }

  const pluginData = nonEmpty(cfg.pluginDataDir)
    ? expandHome(cfg.pluginDataDir, home, platform)
    : nonEmpty(baseEnv?.PAPER_ORCHESTRA_PLUGIN_DATA)
      ? expandHome(baseEnv.PAPER_ORCHESTRA_PLUGIN_DATA, home, platform)
      : defaultPluginDataDir(baseEnv, platform, home);
  env.PAPER_ORCHESTRA_PLUGIN_DATA = String(pluginData);

  const overrides = [
    ["repoDir", "PAPER_ORCHESTRA_REPO"],
    ["outputRoot", "PAPER_ORCHESTRA_OUTPUT_ROOT"],
    ["studioApp", "PAPER_ORCHESTRA_STUDIO_APP"],
    ["studioDataDir", "PAPER_ORCHESTRA_STUDIO_DATA_DIR"],
  ];
  for (const [field, envKey] of overrides) {
    const val = nonEmpty(cfg[field]);
    if (val) env[envKey] = String(expandHome(val, home, platform));
  }

  const hostAgent = nonEmpty(cfg.hostAgent);
  if (hostAgent) {
    env.PO_HOST_AGENT = String(hostAgent);
  }

  return env;
}

/**
 * Build the child environment for the optional Studio Desktop bridge (mcp/server.mjs).
 */
export function buildBridgeEnv(config, baseEnv = process.env, platform = process.platform, home = homedir()) {
  const cfg = { ...DEFAULT_CONFIG, ...(config ?? {}) };
  const env = {};

  for (const key of ["PAPER_ORCHESTRA_STUDIO_APP", "PAPER_ORCHESTRA_STUDIO_DATA_DIR"]) {
    const val = nonEmpty(baseEnv?.[key]);
    if (val) env[key] = String(val);
  }

  const studioApp = nonEmpty(cfg.studioApp);
  if (studioApp) env.PAPER_ORCHESTRA_STUDIO_APP = String(expandHome(studioApp, home, platform));

  const studioDataDir = nonEmpty(cfg.studioDataDir);
  if (studioDataDir) env.PAPER_ORCHESTRA_STUDIO_DATA_DIR = String(expandHome(studioDataDir, home, platform));

  return env;
}

/**
 * Resolve normalized configuration and stdio server specs for Python and Desktop bridge servers.
 */
export function buildServerSpecs(rawConfig, rootDir, opts = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...(rawConfig ?? {}) };
  const platform = opts.platform ?? process.platform;
  const home = opts.home ?? homedir();
  const p = pathApi(platform);

  const callMinutes = Number(cfg.toolCallTimeoutMinutes);
  const startupSeconds = Number(cfg.startupTimeoutSeconds);
  const toolCallTimeoutMs = Math.max(1, Number.isFinite(callMinutes) && callMinutes > 0 ? callMinutes : DEFAULT_CONFIG.toolCallTimeoutMinutes) * 60_000;
  const startupTimeoutMs = Math.min(
    MAX_STARTUP_TIMEOUT_MS,
    Math.max(5, Number.isFinite(startupSeconds) && startupSeconds > 0 ? startupSeconds : DEFAULT_CONFIG.startupTimeoutSeconds) * 1_000,
  );
  const toolLoading = cfg.toolLoading === "eager" ? "eager" : "on-demand";

  const python = {
    serverName: PYTHON_SERVER_NAME,
    transport: "stdio",
    command: resolvePython(cfg.python, { ...opts, platform, home }),
    args: [p.join(rootDir, "server", "paper_orchestra_mcp.py")],
    env: buildPythonEnv(cfg, opts.env, platform, home),
    cwd: home,
    toolCallTimeoutMs,
    startupTimeoutMs,
    toolLoading,
  };

  const bridge = {
    serverName: BRIDGE_SERVER_NAME,
    transport: "stdio",
    command: resolveNode(cfg.node, { ...opts, platform, home }),
    args: [p.join(rootDir, "mcp", "server.mjs")],
    env: buildBridgeEnv(cfg, opts.env, platform, home),
    cwd: home,
    toolCallTimeoutMs,
    startupTimeoutMs,
    toolLoading,
  };

  return {
    config: {
      ...cfg,
      toolLoading,
      enableDesktopBridge: cfg.enableDesktopBridge !== false,
      enableSkills: cfg.enableSkills !== false,
      enableSidebarPanel: cfg.enableSidebarPanel !== false,
    },
    python,
    bridge,
  };
}

function parseFrontmatterBool(raw) {
  if (raw === undefined) return undefined;
  const val = raw.trim().toLowerCase();
  if (["true", "yes", "on", "1"].includes(val)) return true;
  if (["false", "no", "off", "0"].includes(val)) return false;
  return undefined;
}

function unquoteScalar(raw) {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

/**
 * Parse a SKILL.md document (YAML frontmatter + markdown body) without external dependencies.
 */
export function parseSkillMarkdown(raw, filePath = "SKILL.md") {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
  if (!match) {
    throw new Error(`skill markdown ${filePath} has no YAML frontmatter`);
  }

  const lines = match[1].split(/\r?\n/);
  const fields = {};
  let currentKey = "";
  let blockMode = "";
  let blockLines = [];

  const flushBlock = () => {
    if (!currentKey || !blockMode) return;
    if (blockMode.startsWith(">")) {
      fields[currentKey] = blockLines.map((l) => l.trim()).filter(Boolean).join(" ").trim();
    } else {
      fields[currentKey] = blockLines.join("\n").trim();
    }
    currentKey = "";
    blockMode = "";
    blockLines = [];
  };

  for (const line of lines) {
    if (blockMode) {
      if (/^[ \t]+/.test(line) || line.trim() === "") {
        blockLines.push(line.replace(/^[ \t]+/, ""));
        continue;
      }
      flushBlock();
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) {
      const key = kv[1];
      const val = kv[2].trim();
      if (val === ">" || val === ">-" || val === "|" || val === "|-") {
        currentKey = key;
        blockMode = val;
        blockLines = [];
      } else {
        fields[key] = unquoteScalar(val);
        currentKey = key;
      }
    } else if (currentKey && /^[ \t]+/.test(line) && line.trim()) {
      fields[currentKey] = `${fields[currentKey] ? `${fields[currentKey]} ` : ""}${line.trim()}`.trim();
    }
  }
  flushBlock();

  const description = nonEmpty(fields.description);
  if (!description) {
    throw new Error(`skill markdown ${filePath} has no description`);
  }
  const disableModel = parseFrontmatterBool(fields["disable-model-invocation"]);
  const userInvocable = parseFrontmatterBool(fields["user-invocable"]);
  return {
    name: nonEmpty(fields.name),
    description,
    modelInvocable: disableModel !== true,
    userInvocable: userInvocable !== false,
    content: raw.slice(match[0].length).trim(),
  };
}

function isPersistentSkillError(error) {
  const code = error && typeof error === "object" ? error.code : undefined;
  return code === "ENOENT" || code === "ENOTDIR" || (error instanceof Error && /frontmatter|description/.test(error.message));
}

/**
 * Create a DSH skill provider factory compatible with `ctx.skills.registerProvider(...)`.
 */
export function createSkillProvider(rootDir, { providerName = "paper-orchestra-studio", logger } = {}) {
  const skillsRoot = join(rootDir, "skills");
  const reportedFailures = new Map();

  const recordFailure = (skillName, error) => {
    const msg = String(error);
    if (reportedFailures.get(skillName) !== msg) {
      reportedFailures.set(skillName, msg);
      logger?.warn?.(`${providerName}: skill "${skillName}" is unavailable: ${msg}`);
    }
  };

  async function loadSkill(skillName, signal) {
    const filePath = join(skillsRoot, skillName, "SKILL.md");
    try {
      const raw = await readFile(filePath, { encoding: "utf8", signal });
      const parsed = parseSkillMarkdown(raw, filePath);
      reportedFailures.delete(skillName);
      return { kind: "loaded", filePath, ...parsed };
    } catch (error) {
      if (signal?.aborted === true) throw error;
      recordFailure(skillName, error);
      return { kind: "failed", error, persistent: isPersistentSkillError(error) };
    }
  }

  return (control) => ({
    name: providerName,
    async list(options = {}) {
      let entries;
      try {
        entries = await readdir(skillsRoot, { withFileTypes: true });
      } catch (error) {
        if (options.signal?.aborted === true) throw error;
        return { candidates: [], complete: isPersistentSkillError(error) };
      }

      const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
      const reads = await Promise.all(
        dirs.map(async (skillName) => ({ skillName, read: await loadSkill(skillName, options.signal) })),
      );
      const candidates = [];
      for (const { skillName, read } of reads) {
        if (read.kind !== "loaded") continue;
        const directory = join(skillsRoot, skillName);
        candidates.push({
          name: skillName,
          description: read.description,
          invocation: {
            modelInvocable: read.modelInvocable,
            userInvocable: read.userInvocable,
          },
          provider: providerName,
          source: "bundled",
          rank: BUNDLED_SKILL_RANK,
          resourceBase: {
            kind: "directory",
            path: directory.split(sep).join("/"),
          },
          locator: read.filePath,
        });
      }
      return {
        candidates,
        complete: reads.every(({ read }) => read.kind === "loaded" || read.persistent),
      };
    },
    async get(candidate, options = {}) {
      const { rank: _rank, locator: _locator, ...summary } = candidate;
      const read = await loadSkill(candidate.name, options.signal);
      if (read.kind === "failed") {
        if (!read.persistent) throw read.error;
        control?.invalidate?.();
        return undefined;
      }
      return {
        ...summary,
        content: read.content,
      };
    },
  });
}

/**
 * Persistent stdio JSON-RPC bridge driving `paper_orchestra_mcp.py` for the DSH sidebar panel.
 */
export class McpStdioBridge {
  constructor(spec) {
    this.spec = spec;
    this._proc = null;
    this._rl = null;
    this._nextId = 1;
    this._pending = new Map();
    this._starting = null;
    this._closed = false;
    this._stderrTail = "";
  }

  _sendRaw(payload) {
    if (!this._proc?.stdin?.writable) {
      throw new Error("PaperOrchestra MCP bridge stdin is not writable");
    }
    this._proc.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  _failAllPending(err) {
    for (const entry of this._pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this._pending.clear();
  }

  _sendRequestDirect(method, params, timeoutMs) {
    const id = this._nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        // Without this the server works on, and an agent CLI it started keeps using the user's plan.
        try { this._sendRaw({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id, reason: "timeout" } }); } catch {}
        reject(new Error(`MCP request "${method}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this._pending.set(id, { resolve, reject, timer });
      try {
        this._sendRaw({ jsonrpc: "2.0", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this._pending.delete(id);
        reject(err);
      }
    });
  }

  async _ensureStarted() {
    if (this._closed) {
      throw new Error("PaperOrchestra MCP bridge is closed");
    }
    if (this._proc && this._starting === null) return;
    if (this._starting) return this._starting;

    this._starting = (async () => {
      const proc = spawn(this.spec.command, this.spec.args, {
        cwd: this.spec.cwd || homedir(),
        env: { ...process.env, ...(this.spec.env ?? {}) },
        stdio: ["pipe", "pipe", "pipe"],
      });
      this._proc = proc;
      this._stderrTail = "";

      proc.stderr?.on("data", (chunk) => {
        this._stderrTail = (this._stderrTail + chunk.toString("utf8")).slice(-4096);
      });

      const rl = createInterface({ input: proc.stdout, crlfDelay: Infinity });
      this._rl = rl;
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let msg;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          return;
        }
        if (msg && Object.hasOwn(msg, "id") && this._pending.has(msg.id)) {
          const entry = this._pending.get(msg.id);
          this._pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg);
        }
      });

      const cleanupProc = (err) => {
        try { rl.close(); } catch {}
        // A delayed exit from an older process must not cancel new requests.
        if (this._proc !== proc) return;
        this._proc = null;
        this._rl = null;
        this._failAllPending(err);
      };

      proc.stdin.on("error", (err) => {
        cleanupProc(err);
        if (!proc.killed) proc.kill();
      });
      proc.on("error", (err) => cleanupProc(err));
      proc.on("exit", (code, signal) => {
        const detail = this._stderrTail.trim();
        cleanupProc(new Error(`PaperOrchestra MCP exited (${code ?? signal})${detail ? `: ${detail.slice(-300)}` : ""}`));
      });

      const startupMs = Number(this.spec.startupTimeoutMs) || 30_000;
      const initReply = await this._sendRequestDirect(
        "initialize",
        {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "dsh-paper-orchestra-ui", version: "1.7.0" },
        },
        startupMs,
      );
      if (initReply?.error) {
        throw new Error(initReply.error.message || "MCP initialize failed");
      }
      this._sendRaw({ jsonrpc: "2.0", method: "notifications/initialized" });
    })();

    try {
      await this._starting;
    } catch (err) {
      try { this._proc?.kill(); } catch {}
      this._proc = null;
      this._rl = null;
      throw err;
    } finally {
      this._starting = null;
    }
  }

  async request(method, params = {}, timeoutMs = this.spec.toolCallTimeoutMs || 900_000) {
    await this._ensureStarted();
    const reply = await this._sendRequestDirect(method, params, timeoutMs);
    if (reply?.error) {
      return { error: reply.error };
    }
    return { result: reply?.result ?? null };
  }

  close() {
    this._closed = true;
    const proc = this._proc;
    this._proc = null;
    this._starting = null;
    try { this._rl?.close(); } catch {}
    this._rl = null;
    this._failAllPending(new Error("PaperOrchestra MCP bridge closed"));
    if (proc && !proc.killed) {
      try { proc.kill("SIGTERM"); } catch {}
    }
  }
}

/**
 * Build concise model-facing guidance registered into DSH's system prompt.
 */
export function buildGuidance(config) {
  const cfg = { ...DEFAULT_CONFIG, ...(config ?? {}) };
  const onDemand = cfg.toolLoading !== "eager";
  const lines = [
    "PaperOrchestra Studio is active:",
    onDemand
      ? "- Core server (`mcp__paper_orchestra__*`, 42 local workspace analysis, manuscript comparison, scientific writing, literature graph, citation trail, evidence search, LaTeX, and audit tools): call `mcp__paper_orchestra__load_tools` first with the exact tool names listed under \"On-demand tools from MCP server paper_orchestra\" (start with `po_check_environment` when inspecting setup)."
      : "- Core server (`mcp__paper_orchestra__*`): 42 local workspace analysis, manuscript comparison, scientific writing, literature graph, citation trail, evidence search, LaTeX, and audit tools are loaded (start with `po_check_environment` when inspecting setup).",
  ];

  if (cfg.enableDesktopBridge !== false) {
    lines.push(
      onDemand
        ? "- Optional Desktop bridge (`mcp__paper_orchestra_bridge__*`, 71 tools controlling a running PaperOrchestra Studio desktop app): load via `mcp__paper_orchestra_bridge__load_tools` only when interacting with the open Desktop app."
        : "- Optional Desktop bridge (`mcp__paper_orchestra_bridge__*`): 71 tools for controlling a running PaperOrchestra Studio desktop app.",
    );
  }

  if (cfg.enableSkills !== false) {
    lines.push(
      "- 23 bundled `po-*` workflow skills (such as `po-paper-pipeline`, `po-research-studio`, `po-citation-trail`, `po-evidence-search`, `po-submission-auditor`, `po-submission-latex`) are available in the skill catalog.",
    );
  }

  if (cfg.enableSidebarPanel !== false) {
    lines.push(
      "- Users can also open the **PaperOrchestra Studio** panel in DSH's left sidebar for the interactive Workbench and Tool Tree UIs. Do not call `po_ui_snapshot` directly from chat tools (it is reserved for the embedded UI panel).",
    );
  } else {
    lines.push(
      "- DSH does not render interactive `ui://` MCP Apps inline in chat messages: never call `po_ui_snapshot`, and recommend opening PaperOrchestra Studio Desktop or the browser Live Workbench when visual SyncTeX or figure-circle UI is needed.",
    );
  }
  return lines.join("\n");
}

/**
 * List bundled workflow skills (`skills/<name>/SKILL.md`) in sorted order.
 */
export function listBundledSkills(rootDir) {
  try {
    const skillsDir = posix.join(rootDir, "skills");
    return readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(posix.join(skillsDir, entry.name, "SKILL.md")))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

function summarizeServerStatus(mcpServers, name) {
  if (!Array.isArray(mcpServers)) return "unmanaged (direct mcp-client)";
  const found = mcpServers.find((item) => item?.name === name || item?.serverName === name);
  if (!found) return "not registered";
  const st = found.status;
  if (typeof st === "string") return st;
  if (st && typeof st === "object") {
    const state = st.state ?? st.status ?? st.kind ?? "unknown";
    const tools = typeof st.toolCount === "number" ? `, ${st.toolCount} tools` : "";
    const detail = st.error ?? st.message ?? st.diagnostic;
    return `${state}${tools}${detail ? ` (${detail})` : ""}`;
  }
  return "registered";
}

function commandExists(command, exists) {
  if (!command || command === "python3" || command === "python" || command === "node") return "on PATH";
  return exists(command) ? "found" : "MISSING";
}

/**
 * Format a human-readable diagnostics report for the `/po-status` command.
 */
export function formatStatusReport({ config, specs, rootDir, mcpServers, exists = existsSync, version = "1.7.0" }) {
  const cfg = specs.config ?? { ...DEFAULT_CONFIG, ...(config ?? {}) };
  const skills = listBundledSkills(rootDir);
  const pyScript = specs.python.args[0];
  const bridgeScript = specs.bridge.args[0];

  const lines = [
    `PaperOrchestra Studio (DSH plugin v${version})`,
    `- Root: ${rootDir}`,
    `- Tool loading: ${cfg.toolLoading} | Call timeout: ${cfg.toolCallTimeoutMinutes}m | Startup timeout: ${cfg.startupTimeoutSeconds}s`,
    `- Python MCP (${PYTHON_SERVER_NAME}): ${specs.python.command} [${commandExists(specs.python.command, exists)}]`,
    `  script: ${pyScript} [${exists(pyScript) ? "found" : "MISSING"}]`,
    `  status: ${summarizeServerStatus(mcpServers, PYTHON_SERVER_NAME)}`,
    `- Desktop Bridge (${BRIDGE_SERVER_NAME}): ${cfg.enableDesktopBridge ? "enabled" : "disabled"}`,
  ];

  if (cfg.enableDesktopBridge) {
    lines.push(
      `  command: ${specs.bridge.command} [${commandExists(specs.bridge.command, exists)}]`,
      `  script: ${bridgeScript} [${exists(bridgeScript) ? "found" : "MISSING"}]`,
      `  status: ${summarizeServerStatus(mcpServers, BRIDGE_SERVER_NAME)}`,
    );
  }

  lines.push(
    `- Bundled skills: ${cfg.enableSkills ? `${skills.length} enabled` : "disabled"}`,
    `- Left-sidebar panel: ${cfg.enableSidebarPanel !== false ? "enabled" : "disabled"}`,
    `- Env overrides:`,
    `  PAPER_ORCHESTRA_PLUGIN_DATA=${specs.python.env.PAPER_ORCHESTRA_PLUGIN_DATA}`,
  );
  if (specs.python.env.PAPER_ORCHESTRA_REPO) {
    lines.push(`  PAPER_ORCHESTRA_REPO=${specs.python.env.PAPER_ORCHESTRA_REPO}`);
  }
  if (specs.python.env.PAPER_ORCHESTRA_OUTPUT_ROOT) {
    lines.push(`  PAPER_ORCHESTRA_OUTPUT_ROOT=${specs.python.env.PAPER_ORCHESTRA_OUTPUT_ROOT}`);
  }
  if (specs.python.env.PO_HOST_AGENT) {
    lines.push(`  PO_HOST_AGENT=${specs.python.env.PO_HOST_AGENT}`);
  }

  lines.push(
    cfg.toolLoading === "on-demand"
      ? "Smoke test: ask the model to load and call `po_check_environment` via `mcp__paper_orchestra__load_tools`."
      : "Smoke test: ask the model to call `mcp__paper_orchestra__po_check_environment`.",
  );
  return lines.join("\n");
}
