import { createServer } from "node:http";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, readFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { tools, validate } from "./vendor/tools.mjs";
import { agentState, applyAgentChange, listModels } from "./agent-control.mjs";

const APP_ID = "com.paperorchestra.studio";
const BRIDGE_VERSION = 1;
const MAX_FRAME = 4 * 1024 * 1024;
const POLL_INTERVAL = 4000;
const RUN_LIST_BATCH = 4;
const PANEL_PORT = Number(process.env.PAPER_ORCHESTRA_PANEL_PORT || "63584");
const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(HERE, "public");
// A run's console log to show on the 订阅模型 page (`--run-log <file>` or PO_RUN_LOG).
const RUN_LOG = (() => {
  const index = process.argv.indexOf("--run-log");
  const value = index > 0 ? process.argv[index + 1] || "" : process.env.PO_RUN_LOG || "";
  return value.trim() ? resolve(value.trim()) : "";
})();
const toolByName = new Map(tools.map((tool) => [tool.name, tool]));
const panelReadActions = new Set(tools.filter((tool) => tool.annotations.readOnlyHint && !tool.background && !tool.local).map((tool) => tool.name));
const panelReadJobIds = new Set();
const logStates = new Map();
const logRequests = new Map();
let panelToken;
const clients = new Set();
let endpointCache;
let latestSnapshot;
let snapshotRequest;
let lastSnapshotJson = "";

function dataDir() {
  const override = process.env.PAPER_ORCHESTRA_STUDIO_DATA_DIR;
  if (override) return resolve(override);
  if (platform() === "darwin") return join(homedir(), "Library", "Application Support", APP_ID);
  if (platform() === "win32") {
    return join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), APP_ID);
  }
  throw new Error("PaperOrchestra Studio bridge supports macOS and Windows only.");
}

async function readPanelToken() {
  const file = await open(join(dataDir(), "control-panel-session.json"), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 4096 || (process.getuid && (info.uid !== process.getuid() || (info.mode & 0o077) !== 0))) {
      throw new Error("Control panel session file is not private to the current user.");
    }
    const session = JSON.parse(await file.readFile({ encoding: "utf8" }));
    if (session.version !== 1 || session.port !== PANEL_PORT || !/^[0-9a-f]{48}$/.test(session.token || "")) {
      throw new Error("Control panel session file is invalid.");
    }
    return session.token;
  } finally {
    await file.close();
  }
}

async function ensurePanelToken() {
  try {
    return await readPanelToken();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  await mkdir(dataDir(), { recursive: true });
  const token = randomBytes(24).toString("hex");
  const sessionPath = join(dataDir(), "control-panel-session.json");
  try {
    const file = await open(
      sessionPath,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0),
      0o600
    );
    try {
      await file.writeFile(JSON.stringify({ version: 1, port: PANEL_PORT, token }), "utf8");
    } finally {
      await file.close();
    }
    return token;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    return readPanelToken();
  }
}

function panelUrl() {
  return `http://127.0.0.1:${PANEL_PORT}/?panel=1#key=${panelToken}`;
}

function openPanelUrl(url) {
  // The default browser is launched only with our generated loopback URL.
  const child = platform() === "win32"
    ? spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore", windowsHide: true })
    : spawn(platform() === "darwin" ? "open" : "xdg-open", [url], { detached: true, stdio: "ignore" });
  child.on("error", error => console.error(`Open the printed panel URL manually: ${error.message}`));
  child.unref();
}

function proveInstance(token, nonce) {
  return createHmac("sha256", token).update(`PaperOrchestra panel instance v1:${nonce}`).digest("hex");
}

async function openExistingPanel() {
  const token = await readPanelToken();
  const nonce = randomBytes(24).toString("hex");
  const proof = await fetch(`http://127.0.0.1:${PANEL_PORT}/api/instance?nonce=${nonce}`, {
    redirect: "error",
    signal: AbortSignal.timeout(2000)
  });
  if (!proof.ok || await proof.text() !== proveInstance(token, nonce)) {
    throw new Error("The service on the panel port could not verify its identity.");
  }
}

async function readEndpoint() {
  const file = await open(join(dataDir(), "codex-bridge.json"), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 4096 || (process.getuid && (info.uid !== process.getuid() || (info.mode & 0o077) !== 0))) {
      throw new Error("Studio bridge file is not private to the current user.");
    }
    const endpoint = JSON.parse(await file.readFile({ encoding: "utf8" }));
    if (endpoint.version !== BRIDGE_VERSION) throw new Error("Studio and panel bridge versions do not match.");
    if (!Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535 || !/^[0-9a-f]{64}$/.test(endpoint.token)) {
      throw new Error("Studio bridge file is invalid.");
    }
    endpointCache = endpoint;
    return endpoint;
  } finally {
    await file.close();
  }
}

function rpc(endpoint, payload) {
  return new Promise((resolvePromise, reject) => {
    const message = JSON.stringify({ ...payload, version: BRIDGE_VERSION, token: endpoint.token }) + "\n";
    if (Buffer.byteLength(message) > MAX_FRAME) {
      reject(new Error("Studio request exceeds 4 MiB."));
      return;
    }
    const socket = createConnection({ host: "127.0.0.1", port: endpoint.port });
    let size = 0;
    const chunks = [];
    socket.setTimeout(6000);
    socket.once("connect", () => socket.write(message));
    socket.once("error", reject);
    socket.once("timeout", () => socket.destroy(new Error("Studio bridge did not respond.")));
    socket.once("end", () => reject(new Error("Studio closed the bridge connection.")));
    socket.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_FRAME) {
        socket.destroy(new Error("Studio response exceeds 4 MiB."));
        return;
      }
      chunks.push(chunk);
      if (!chunk.includes(10)) return;
      socket.destroy();
      try {
        const response = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (response.error) reject(new Error(response.error));
        else resolvePromise(response.result);
      } catch {
        reject(new Error("Studio bridge returned invalid JSON."));
      }
    });
  });
}

async function bridgeStatus() {
  try {
    const endpoint = endpointCache ?? (await readEndpoint());
    const reply = await rpc(endpoint, { method: "ping" });
    return { connected: reply?.connected === true, bridgeVersion: BRIDGE_VERSION, port: endpoint.port };
  } catch (error) {
    endpointCache = undefined;
    return { connected: false, detail: error.message };
  }
}

async function bridgeRpc(method, args = {}) {
  const endpoint = endpointCache ?? (await readEndpoint());
  return rpc(endpoint, { ...args, method });
}

async function waitForJob(job, timeoutMs = 12000) {
  if (!job?.jobId) return job;
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const current = await bridgeRpc("job", { jobId: job.jobId });
    if (current.state === "succeeded") return current.result;
    if (current.state === "failed") throw new Error(current.error || "Studio job failed.");
    if (current.state === "cancelled") return current;
    await delay(150);
  }
  return job;
}

async function invokeTool(name, args = {}, options = {}) {
  const tool = toolByName.get(name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);
  validate(args, tool.inputSchema);
  const mapped = tool.args(args);

  if (tool.local) {
    if (name === "studio_status") return bridgeStatus();
    if (name === "list_jobs") return bridgeRpc("list_jobs");
    if (name === "job_status") return bridgeRpc("job", { jobId: mapped.jobId });
    if (name === "cancel_job") return bridgeRpc("cancel", { jobId: mapped.jobId });
    if (name === "open_studio") return bridgeRpc("submit", { requestId: randomUUID(), command: "show_studio_view", args: { tab: mapped.tab ?? "workspace" } }).then(waitForJob);
    throw new Error(`Unsupported local tool: ${name}`);
  }

  const requestId = randomUUID();
  const job = await bridgeRpc("submit", { requestId, command: tool.command, args: mapped });
  if (options.panelRead && job?.jobId) {
    panelReadJobIds.add(job.jobId);
    if (panelReadJobIds.size > 1024) panelReadJobIds.delete(panelReadJobIds.values().next().value);
  }
  if (tool.background || options.background) return job;
  return waitForJob(job, options.timeoutMs ?? 12000);
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.value)) return value.value;
  if (Array.isArray(value?.items)) return value.items;
  return [];
}

function isWarningLog(entry) {
  const line = String(entry.line || "");
  if (/token usage:.*\b0 failed\b/i.test(line)) return false;
  return /warning|\berror\b|\bfailed\b|\bexception\b|traceback|no figures|警告|错误|失败/i.test(line);
}

function readRunLogTail(runId) {
  const pending = logRequests.get(runId);
  if (pending) return pending;
  const request = readRunLogPages(runId).finally(() => logRequests.delete(runId));
  logRequests.set(runId, request);
  return request;
}

async function readRunLogPages(runId) {
  const previous = logStates.get(runId);
  let afterId = previous?.lastId || 0;
  let batch = asArray(await invokeTool("get_run_logs", { runId, afterId, limit: 200 }, { panelRead: true }));
  const recent = [...(previous?.recent || []), ...batch];
  const warnings = [...(previous?.warnings || []), ...batch.filter(isWarningLog)];
  while (batch.length === 200) {
    afterId = batch.at(-1).id;
    batch = asArray(await invokeTool("get_run_logs", { runId, afterId, limit: 200 }, { panelRead: true }));
    recent.push(...batch);
    warnings.push(...batch.filter(isWarningLog));
  }
  if (batch.length) afterId = batch.at(-1).id;
  const next = {
    lastId: afterId,
    recent: recent.slice(-500),
    warnings: warnings.slice(-6)
  };
  logStates.set(runId, next);
  if (logStates.size > 64) logStates.delete(logStates.keys().next().value);
  return { logs: next.recent.slice(-100), warnings: next.warnings };
}

async function readRunDetails(run) {
  const [logResult, artifactResult] = await Promise.allSettled([
    readRunLogTail(run.id),
    run.runDir ? invokeTool("get_run_artifacts_summary", { runDir: run.runDir }, { panelRead: true }) : null
  ]);
  const notices = [];
  if (logResult.status === "rejected") notices.push(`日志读取失败：${logResult.reason.message}`);
  if (artifactResult.status === "rejected") notices.push(`产物读取失败：${artifactResult.reason.message}`);
  return {
    logs: logResult.value?.logs ?? [],
    warningLines: logResult.value?.warnings ?? [],
    artifacts: artifactResult.value ?? null,
    notices
  };
}

function pickActiveRun(runs) {
  return runs.find((run) => run.status === "running") || runs[0] || null;
}

async function listProjectRuns(projects) {
  const withRuns = projects.filter(project => project.runCount > 0);
  const runs = [];
  let failures = 0;
  // Leave slots available for user-initiated commands on the desktop bridge.
  for (let offset = 0; offset < withRuns.length; offset += RUN_LIST_BATCH) {
    const batch = withRuns.slice(offset, offset + RUN_LIST_BATCH);
    const results = await Promise.allSettled(
      batch.map(project => invokeTool("list_runs", { projectId: project.id }, { panelRead: true }))
    );
    for (const result of results) {
      if (result.status === "fulfilled" && !result.value?.jobId) runs.push(...asArray(result.value));
      else failures += 1;
    }
  }
  return { runs, failures };
}

async function buildSnapshot() {
  const generatedAt = new Date().toISOString();
  const status = await bridgeStatus();
  if (!status.connected) {
    return { generatedAt, status, projects: [], jobs: [], runs: [], selectedRun: null, logs: [], artifacts: null, notices: ["Studio 未连接。请打开 PaperOrchestra Studio 后等待自动重连。"] };
  }

  const [projectsRaw, jobsRaw] = await Promise.allSettled([invokeTool("list_projects", {}, { panelRead: true }), invokeTool("list_jobs")]);
  const projects = projectsRaw.status === "fulfilled" ? asArray(projectsRaw.value) : [];
  const jobs = jobsRaw.status === "fulfilled"
    ? asArray(jobsRaw.value).filter((job) => !panelReadJobIds.has(job.jobId) && !panelReadActions.has(job.action)).slice(0, 16)
    : [];
  const notices = [];
  if (projectsRaw.status === "rejected") notices.push(`项目读取失败：${projectsRaw.reason.message}`);
  if (jobsRaw.status === "rejected") notices.push(`作业读取失败：${jobsRaw.reason.message}`);

  const { runs, failures } = await listProjectRuns(projects);
  if (failures) notices.push(`${failures} 个项目的运行记录暂时无法读取。`);
  runs.sort((a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")));
  const selectedRun = pickActiveRun(runs);

  const detail = selectedRun ? await readRunDetails(selectedRun) : { logs: [], warningLines: [], artifacts: null, notices: [] };

  return { generatedAt, status, projects, jobs, runs, selectedRun, ...detail, notices: [...notices, ...detail.notices] };
}

function sseSend(client, event, data) {
  client.write(`event: ${event}\n`);
  client.write(`data: ${JSON.stringify(data)}\n\n`);
}

function refreshSnapshot() {
  snapshotRequest ??= pollSnapshot().finally(() => { snapshotRequest = undefined; });
  return snapshotRequest;
}

async function pollSnapshot() {
  let snapshot;
  try {
    snapshot = await buildSnapshot();
  } catch (error) {
    snapshot = { generatedAt: new Date().toISOString(), status: { connected: false, detail: error.message }, projects: [], jobs: [], runs: [], selectedRun: null, logs: [], artifacts: null, notices: [error.message] };
  }
  const { generatedAt, ...data } = snapshot;
  const json = JSON.stringify(data);
  latestSnapshot = snapshot;
  if (json !== lastSnapshotJson) {
    lastSnapshotJson = json;
    for (const client of clients) sseSend(client, "snapshot", snapshot);
  }
  return snapshot;
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolvePromise, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        req.destroy(new Error("Request body exceeds 2 MiB."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolvePromise(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

function cookieToken(req) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)po_session=([0-9a-f]+)/);
  return match?.[1];
}

function authorized(req, write = false) {
  if (cookieToken(req) !== panelToken) return false;
  if (write && req.headers["x-panel-token"] !== panelToken) return false;
  return true;
}

function validOrigin(req, port) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost") && url.port === String(port);
  } catch {
    return false;
  }
}

const server = createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, "http://127.0.0.1");
  } catch {
    return sendJson(res, 400, { error: "Invalid request URL." });
  }
  const port = server.address()?.port;

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

  if (url.pathname === "/" || url.pathname === "/index.html") {
    try {
      const html = await readFile(join(PUBLIC_DIR, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(html);
    } catch {
      sendJson(res, 500, { error: "Panel UI is missing." });
    }
    return;
  }

  if (url.pathname === "/api/pair" && req.method === "POST") {
    if (!validOrigin(req, port)) return sendJson(res, 403, { error: "Invalid origin." });
    try {
      const body = await readBody(req);
      if (body.token !== panelToken) return sendJson(res, 403, { error: "Invalid panel key." });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": `po_session=${panelToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`,
        "Cache-Control": "no-store"
      });
      res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (url.pathname === "/api/instance" && req.method === "GET") {
    const nonce = url.searchParams.get("nonce") ?? "";
    if (!validOrigin(req, port) || !/^[0-9a-f]{48}$/.test(nonce)) return sendJson(res, 400, { error: "Invalid instance challenge." });
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(proveInstance(panelToken, nonce));
  }

  if (!authorized(req, req.method !== "GET")) return sendJson(res, 401, { error: "Panel is not paired. Open the panel using the keyed URL." });
  if (!validOrigin(req, port)) return sendJson(res, 403, { error: "Invalid origin." });

  if (url.pathname === "/api/catalogue" && req.method === "GET") {
    return sendJson(res, 200, tools.map(({ name, description, inputSchema, annotations, background, local, command }) => ({ name, description, inputSchema, annotations, background, local, command })));
  }

  if (url.pathname === "/api/snapshot" && req.method === "GET") {
    return sendJson(res, 200, await refreshSnapshot());
  }

  if (url.pathname === "/api/run-logs" && req.method === "GET") {
    const runId = url.searchParams.get("runId");
    if (!runId || !/^[0-9a-fA-F-]{36}$/.test(runId)) return sendJson(res, 400, { error: "Invalid runId." });
    try {
      const result = await readRunLogTail(runId);
      return sendJson(res, 200, result);
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  if (url.pathname === "/api/run-details" && req.method === "GET") {
    const runId = url.searchParams.get("runId");
    const snapshot = latestSnapshot ?? await refreshSnapshot();
    const run = snapshot.runs.find(item => item.id === runId);
    if (!run) return sendJson(res, 404, { error: "运行未找到，请刷新 Studio 的运行列表。" });
    return sendJson(res, 200, await readRunDetails(run));
  }

  if (url.pathname === "/api/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 3000\n\n");
    clients.add(res);
    if (latestSnapshot) sseSend(res, "snapshot", latestSnapshot);
    void refreshSnapshot(); // polling stops while no page is open, so the stored one may be old
    const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 15000);
    req.on("close", () => {
      clearInterval(heartbeat);
      clients.delete(res);
    });
    return;
  }

  if (url.pathname === "/api/tool" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const tool = toolByName.get(body.name);
      if (!tool) return sendJson(res, 400, { error: "Unknown tool." });
      const readOnly = tool.annotations?.readOnlyHint === true;
      if (!readOnly && body.confirmed !== true) return sendJson(res, 400, { error: "This action needs explicit confirmation in the panel." });
      if (tool.annotations?.destructiveHint === true && body.confirmation !== tool.name) {
        return sendJson(res, 400, { error: `Type ${tool.name} to confirm this destructive action.` });
      }
      const result = await invokeTool(tool.name, body.args ?? {}, { background: body.background === true });
      return sendJson(res, 200, { result });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  if (url.pathname === "/api/agents" && req.method === "GET") {
    const since = Number.parseFloat(url.searchParams.get("since") || "0");
    try {
      return sendJson(res, 200, await agentState({ since: Number.isFinite(since) && since > 0 ? since : 0, runLog: RUN_LOG }));
    } catch (error) {
      return sendJson(res, 500, { error: error.message });
    }
  }

  if (url.pathname === "/api/agents/models" && req.method === "GET") {
    try {
      return sendJson(res, 200, await listModels(url.searchParams.get("agent") || "", { refresh: url.searchParams.get("refresh") === "1" }));
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  if (url.pathname === "/api/agents/control" && req.method === "POST") {
    try {
      const control = await applyAgentChange(await readBody(req));
      return sendJson(res, 200, { ok: true, control });
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message });
    }
  }

  if (url.pathname === "/api/open-studio" && req.method === "POST") {
    try {
      const result = await invokeTool("open_studio", { tab: "workspace" });
      return sendJson(res, 200, { result });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  return sendJson(res, 404, { error: "Not found." });
});

async function startPanel() {
  if (!Number.isInteger(PANEL_PORT) || PANEL_PORT < 1 || PANEL_PORT > 65535) {
    throw new Error("PAPER_ORCHESTRA_PANEL_PORT must be an integer from 1 to 65535.");
  }
  panelToken = await ensurePanelToken();
  server.listen(PANEL_PORT, "127.0.0.1", async () => {
    const url = panelUrl();
    console.log(`PaperOrchestra control panel: ${url}`);
    if (RUN_LOG) console.log(`Run log shown on the 订阅模型 page: ${RUN_LOG}`);
    await refreshSnapshot();
    // Every poll is several Studio jobs, one per project: ask only while a page is there to show it.
    setInterval(() => { if (clients.size) void refreshSnapshot(); }, POLL_INTERVAL);
    if (process.argv.includes("--open")) openPanelUrl(url);
  });
}

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    void (async () => {
      try {
        await openExistingPanel();
        console.log(`PaperOrchestra control panel is already running: ${panelUrl()}`);
        if (process.argv.includes("--open")) openPanelUrl(panelUrl());
        process.exit(0);
      } catch (detail) {
        console.error(`Panel port ${PANEL_PORT} is occupied by another service: ${detail.message}`);
        process.exit(1);
      }
    })();
    return;
  }
  console.error(`PaperOrchestra control panel failed to start: ${error.message}`);
  process.exit(1);
});

startPanel().catch((error) => {
  console.error(`PaperOrchestra control panel failed to start: ${error.message}`);
  process.exit(1);
});

function shutdown() {
  for (const client of clients) client.end();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
