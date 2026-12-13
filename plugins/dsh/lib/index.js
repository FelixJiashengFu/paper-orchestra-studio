// DeepSeek Harness (DSH) host plugin entrypoint for PaperOrchestra Studio.
// Mounts the zero-dependency Python MCP server (`paper_orchestra`), the optional
// Studio Desktop bridge (`paper_orchestra_bridge`), all 19 shared `po-*` skills,
// concise system-prompt guidance, and the `/po-status` diagnostic command.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import z from "@deepseek-ai/schemastery";
import * as mcpClient from "@deepseek-ai/dsh-mcp-client";
import * as skillFilesystem from "@deepseek-ai/dsh-skill-filesystem";
import {
  DEFAULT_CONFIG,
  PLUGIN_ID,
  buildGuidance,
  buildServerSpecs,
  formatStatusReport,
} from "./core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export const name = PLUGIN_ID;

export const Config = z.object({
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
    .description("Register the 19 bundled po-* scientific writing, audit, and research skills."),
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
});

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
  const existingManager = ctx.mcpManager ?? ctx.get?.("mcpManager");
  const label = `${PLUGIN_ID}:${spec.serverName}`;

  if (existingManager) {
    if (typeof ctx.effect === "function") {
      ctx.effect(() => registerWithManager(existingManager, spec), label);
    } else {
      registerWithManager(existingManager, spec);
    }
    return;
  }

  if ((profileName === "desktop" || profileName === "web") && typeof ctx.inject === "function") {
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

  ctx.plugin(mcpClient, {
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
}

export function apply(ctx, rawConfig = {}) {
  const specs = buildServerSpecs(rawConfig, root);

  mountServer(ctx, specs.python);
  if (specs.config.enableDesktopBridge) {
    mountServer(ctx, specs.bridge);
  }

  if (specs.config.enableSkills) {
    ctx.plugin(skillFilesystem, {
      providerName: "paper-orchestra-studio",
      includeDefaultRoots: false,
      customSkillDirs: [join(root, "skills")],
      watch: false,
    });
  }

  ctx.inject?.(["systemPrompt"], (scope) => {
    const order = scope.systemPrompt.getSectionOrder?.("MCP_SERVERS") ?? 10100;
    scope.systemPrompt.section({
      name: "paper-orchestra-studio:guidance",
      order,
      text: buildGuidance(specs.config),
    });
  });

  ctx.inject?.(["commands"], (scope) => {
    scope.commands.register({
      definitionId: PLUGIN_ID,
      name: "po-status",
      description: "Inspect PaperOrchestra Studio MCP servers, Python/Node paths, and bundled skills",
      handler: () => ({
        kind: "success",
        text: formatStatusReport({
          config: specs.config,
          specs,
          rootDir: root,
          mcpServers: ctx.get?.("mcpManager")?.list?.(),
        }),
      }),
    });
  });
}
