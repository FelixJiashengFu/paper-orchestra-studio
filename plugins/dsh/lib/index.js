// DeepSeek Harness (DSH) host plugin entrypoint for PaperOrchestra Studio.
// Uses zero brittle static @deepseek-ai/* imports so it loads cleanly inside both
// DSH Desktop's bundled Cordis host and plain Node environments.

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_UI_RPC_METHODS,
  DEFAULT_CONFIG,
  McpStdioBridge,
  PLUGIN_ID,
  buildGuidance,
  buildServerSpecs,
  createSkillProvider,
  formatStatusReport,
  listBundledSkills,
} from "./core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_RPC_BODY_BYTES = 2 * 1024 * 1024;
const PLUGIN_VERSION = "1.6.0";

function loadSchemastery() {
  try {
    const req = createRequire(import.meta.url);
    const mod = req("@deepseek-ai/schemastery");
    return mod?.default ?? mod ?? null;
  } catch {
    return null;
  }
}

const z = loadSchemastery();

export const name = PLUGIN_ID;

export const Config = z
  ? z.object({
      python: z
        .string()
        .default(DEFAULT_CONFIG.python)
        .description("Python executable for paper_orchestra_mcp.py ('auto', 'python3', or an absolute path)."),
      node: z
        .string()
        .default(DEFAULT_CONFIG.node)
        .description("Node.js executable for the optional Studio Desktop bridge ('auto', 'node', or an absolute path)."),
      toolLoading: z
        .union(["on-demand", "eager"])
        .default(DEFAULT_CONFIG.toolLoading)
        .description("Load MCP tools on demand via load_tools (recommended for DSH 0.3+) or send all schemas upfront ('eager')."),
      enableDesktopBridge: z
        .boolean()
        .default(DEFAULT_CONFIG.enableDesktopBridge)
        .description("Also expose the 71 PaperOrchestra Studio Desktop bridge tools (requires the Studio desktop app when called)."),
      enableSkills: z
        .boolean()
        .default(DEFAULT_CONFIG.enableSkills)
        .description("Register the 23 bundled po-* scientific writing, audit, and research skills."),
      enableSidebarPanel: z
        .boolean()
        .default(DEFAULT_CONFIG.enableSidebarPanel)
        .description("Show the interactive PaperOrchestra Studio Workbench & Tool Tree panel in DSH's left sidebar."),
      toolCallTimeoutMinutes: z
        .number()
        .min(1)
        .max(120)
        .default(DEFAULT_CONFIG.toolCallTimeoutMinutes)
        .description("Maximum minutes to wait for a single MCP tool call (1-120)."),
      startupTimeoutSeconds: z
        .number()
        .min(5)
        .max(120)
        .default(DEFAULT_CONFIG.startupTimeoutSeconds)
        .description("Startup handshake budget for each stdio MCP server in seconds (5-120)."),
      repoDir: z
        .string()
        .default(DEFAULT_CONFIG.repoDir)
        .description("Optional override for PAPER_ORCHESTRA_REPO (backend paper-orchestra directory)."),
      pluginDataDir: z
        .string()
        .default(DEFAULT_CONFIG.pluginDataDir)
        .description("Optional override for PAPER_ORCHESTRA_PLUGIN_DATA (shared plugin state/cache directory)."),
      outputRoot: z
        .string()
        .default(DEFAULT_CONFIG.outputRoot)
        .description("Optional override for PAPER_ORCHESTRA_OUTPUT_ROOT (default run output directory)."),
      studioApp: z
        .string()
        .default(DEFAULT_CONFIG.studioApp)
        .description("Optional override for PAPER_ORCHESTRA_STUDIO_APP (path to PaperOrchestra Studio executable/.app)."),
      studioDataDir: z
        .string()
        .default(DEFAULT_CONFIG.studioDataDir)
        .description("Optional override for PAPER_ORCHESTRA_STUDIO_DATA_DIR (shared Studio database directory)."),
      hostAgent: z
        .union(["", "auto", "claude-code", "codex", "antigravity", "qoder", "codebuddy", "muse", "off"])
        .default(DEFAULT_CONFIG.hostAgent)
        .description("Optional override for PO_HOST_AGENT (leave empty to use paper-orchestra/.env)."),
    })
  : undefined;

function registerWithManager(manager, spec) {
  const entry = {
    transport: spec.transport,
    command: spec.command,
    args: spec.args,
    env: spec.env,
    cwd: spec.cwd,
    toolCallTimeoutMs: spec.toolCallTimeoutMs,
    startupTimeoutMs: spec.startupTimeoutMs,
    toolLoading: spec.toolLoading,
  };
  try {
    return manager.register(spec.serverName, entry);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/toolLoading/i.test(message)) throw error;
    const { toolLoading: _ignored, ...legacyEntry } = entry;
    return manager.register(spec.serverName, legacyEntry);
  }
}

function mountServer(ctx, spec) {
  const profileName = ctx.get?.("profileContext")?.name;
  const hasManager = Boolean(ctx.get?.("mcpManager"));
  const label = `${PLUGIN_ID}:${spec.serverName}`;

  if ((hasManager || profileName === "desktop" || profileName === "web") && typeof ctx.inject === "function") {
    ctx.inject(["mcpManager"], (scope) => {
      const manager = scope.mcpManager ?? scope.get?.("mcpManager");
      if (!manager) return;
      if (typeof scope.effect === "function") {
        scope.effect(() => registerWithManager(manager, spec), label);
      } else {
        registerWithManager(manager, spec);
      }
    });
    return;
  }

  if (hasManager) {
    const manager = ctx.get("mcpManager");
    if (typeof ctx.effect === "function") {
      ctx.effect(() => registerWithManager(manager, spec), label);
    } else {
      registerWithManager(manager, spec);
    }
    return;
  }

  void import("@deepseek-ai/dsh-mcp-client")
    .then((mcpClient) => {
      ctx.plugin?.(mcpClient, {
        serverName: spec.serverName,
        transport: spec.transport,
        command: spec.command,
        args: spec.args,
        env: spec.env,
        cwd: spec.cwd,
        toolCallTimeoutMs: spec.toolCallTimeoutMs,
        startupTimeoutMs: spec.startupTimeoutMs,
        failOnStartupError: false,
        toolLoading: spec.toolLoading,
      });
    })
    .catch((err) => {
      ctx.get?.("logger")?.warn?.(`${PLUGIN_ID}: mcp-client fallback unavailable for ${spec.serverName}: ${String(err)}`);
    });
}

function isLiveOwner(peer) {
  return peer?.principal?.kind === "owner" && peer.signal?.aborted !== true;
}

function checkConnection(scope, req, peer) {
  // DSH 0.3 authenticates before dispatch. Calling admit() a second time
  // from our Cordis scope would access connection.authentication without inject.
  if (peer !== undefined) return isLiveOwner(peer);

  // DSH 0.2 supplies only (req, res). Never grant access without a verifier.
  const conn = scope.get?.("connection");
  if (typeof conn?.admit === "function") {
    const admission = conn.admit(req);
    return admission?.rejection === undefined && isLiveOwner(admission?.peer);
  }
  return typeof conn?.requestRejection === "function" && conn.requestRejection(req) === undefined;
}

async function readJsonBody(req) {
  if (req && typeof req.body === "object" && req.body !== null) {
    return req.body;
  }
  if (typeof req?.body === "string") {
    return JSON.parse(req.body);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_RPC_BODY_BYTES) {
      const err = new Error("Request body exceeds 2 MB limit");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

function mountSidebarRoutes(ctx, specs) {
  ctx.inject?.(["webServer"], (scope) => {
    const webServer = scope.webServer ?? scope.get?.("webServer");
    if (!webServer?.register) return;

    const bridge = new McpStdioBridge(specs.python);
    const uiCache = new Map();
    const readUiHtml = async (fileName) => {
      if (!uiCache.has(fileName)) {
        uiCache.set(fileName, await readFile(join(root, "assets", "ui", fileName), "utf8"));
      }
      return uiCache.get(fileName);
    };

    if (typeof scope.effect === "function") {
      scope.effect(() => () => bridge.close(), `${PLUGIN_ID}:ui-bridge`);
    }

    const serveHtml = (fileName) => async (req, res) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      try {
        const html = await readUiHtml(fileName);
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "content-length": Buffer.byteLength(html),
          "cache-control": "no-cache",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
        });
        res.end(req.method === "HEAD" ? undefined : html);
      } catch (err) {
        res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
        res.end(`Failed to load ${fileName}: ${String(err)}`);
      }
    };

    const healthHandler = (req, res) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      sendJson(res, 200, {
        ok: true,
        version: PLUGIN_VERSION,
        python: specs.python.command,
        node: specs.bridge.command,
        toolLoading: specs.config.toolLoading,
        skillCount: specs.config.enableSkills ? listBundledSkills(root).length : 0,
        mcpServers: (ctx.get?.("mcpManager")?.list?.() ?? [])
          .filter(({ name }) => name === specs.python.serverName || name === specs.bridge.serverName)
          .map(({ name, status }) => ({ name, status })),
      });
    };

    const rpcHandler = async (req, res) => {
      if (req.method !== "POST") {
        res.writeHead(405);
        res.end();
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const code = err?.statusCode === 413 ? 413 : 400;
        sendJson(res, code, {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : "Invalid JSON" },
        });
        return;
      }

      const id = body?.id ?? null;
      const method = body?.method;
      const params = body?.params && typeof body.params === "object" ? body.params : {};
      if (typeof method !== "string" || !ALLOWED_UI_RPC_METHODS.has(method)) {
        sendJson(res, 400, {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not allowed in DSH UI bridge: ${String(method)}` },
        });
        return;
      }

      try {
        const reply = await bridge.request(method, params, specs.python.toolCallTimeoutMs);
        if (reply.error) {
          sendJson(res, 200, { jsonrpc: "2.0", id, error: reply.error });
        } else {
          sendJson(res, 200, { jsonrpc: "2.0", id, result: reply.result });
        }
      } catch (err) {
        sendJson(res, 500, {
          jsonrpc: "2.0",
          id,
          error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
        });
      }
    };

    const routeTable = [
      ["/paper-orchestra-studio/workbench", serveHtml("workbench.html")],
      ["/paper-orchestra-studio/tool-tree", serveHtml("tool-tree.html")],
      ["/paper-orchestra-studio/health", healthHandler],
      ["/paper-orchestra-studio/rpc", rpcHandler],
    ];

    const registerRoutes = () => {
      const disposers = [];
      for (const [routePath, handler] of routeTable) {
        try {
          const off = webServer.register({
            kind: "exact",
            path: routePath,
            auth: "required",
            handler(req, res, peer) {
              if (!checkConnection(scope, req, peer)) {
                res.writeHead(403, { "cache-control": "no-store" });
                res.end("forbidden");
                return;
              }
              return handler(req, res);
            },
          });
          if (typeof off === "function") disposers.push(off);
        } catch (err) {
          scope.get?.("logger")?.warn?.(`${PLUGIN_ID}: failed to register route ${routePath}: ${String(err)}`);
        }
      }
      return () => {
        for (const off of disposers) {
          try {
            off();
          } catch {
            // Ignore cleanup errors during teardown.
          }
        }
      };
    };

    if (typeof scope.effect === "function") {
      scope.effect(registerRoutes, `${PLUGIN_ID}:ui-routes`);
    } else {
      registerRoutes();
    }
  });
}

export function apply(ctx, rawConfig = {}) {
  const specs = buildServerSpecs(rawConfig, root);

  // DSH's MCP loader does not filter _meta.ui.visibility. Only the
  // authenticated sidebar bridge needs the full tool set, including snapshots.
  mountServer(ctx, { ...specs.python, args: [...specs.python.args, "--model-only"] });
  if (specs.config.enableDesktopBridge) {
    mountServer(ctx, specs.bridge);
  }

  if (specs.config.enableSkills) {
    ctx.inject?.(["skills"], (scope) => {
      const skills = scope.skills ?? scope.get?.("skills");
      if (!skills?.registerProvider) return;
      skills.registerProvider(createSkillProvider(root, { logger: scope.get?.("logger") }));
    });
  }

  if (specs.config.enableSidebarPanel) {
    mountSidebarRoutes(ctx, specs);
  }

  ctx.inject?.(["systemPrompt"], (scope) => {
    const order = scope.systemPrompt.getSectionOrder?.("MCP_SERVERS") ?? 10100;
    scope.systemPrompt.section({
      name: "paper-orchestra-studio:guidance",
      order,
      interpolate: false,
      text: buildGuidance(specs.config),
    });
  });

  ctx.inject?.(["commands"], (scope) => {
    scope.commands.register({
      definitionId: PLUGIN_ID,
      name: "po-status",
      description: "Inspect PaperOrchestra Studio MCP servers, Python/Node paths, sidebar UI, and bundled skills",
      handler: () => ({
        kind: "success",
        text: formatStatusReport({
          config: specs.config,
          specs,
          rootDir: root,
          mcpServers: ctx.get?.("mcpManager")?.list?.(),
          version: PLUGIN_VERSION,
        }),
      }),
    });
  });
}
