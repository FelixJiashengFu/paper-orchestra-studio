import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  BRIDGE_SERVER_NAME,
  BUNDLED_SKILL_RANK,
  DEFAULT_CONFIG,
  McpStdioBridge,
  PLUGIN_ID,
  PYTHON_SERVER_NAME,
  buildBridgeEnv,
  buildGuidance,
  buildPythonEnv,
  buildServerSpecs,
  createSkillProvider,
  defaultPluginDataDir,
  expandHome,
  formatStatusReport,
  parseSkillMarkdown,
  resolveNode,
  resolvePython,
} from "../lib/core.js";
import * as pluginEntry from "../lib/index.js";

const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("expandHome expands tilde paths safely", () => {
  assert.equal(expandHome("~", "/Users/tester", "darwin"), "/Users/tester");
  assert.equal(expandHome("~/research/out", "/Users/tester", "darwin"), "/Users/tester/research/out");
  assert.equal(expandHome("~\\research\\out", "C:\\Users\\tester", "win32"), "C:\\Users\\tester\\research\\out");
  assert.equal(expandHome("/abs/path", "/Users/tester", "darwin"), "/abs/path");
  assert.equal(expandHome("  ", "/Users/tester", "darwin"), "");
});

test("resolvePython honors explicit overrides, venv, PATH, and GUI fallbacks", () => {
  assert.equal(resolvePython("python3"), "python3");
  assert.equal(resolvePython("python"), "python");
  assert.equal(
    resolvePython("~/custom/python3", { home: "/Users/alice", platform: "darwin" }),
    "/Users/alice/custom/python3",
  );

  // PAPER_ORCHESTRA_PYTHON wins when present and existing
  assert.equal(
    resolvePython("auto", {
      env: { PAPER_ORCHESTRA_PYTHON: "/opt/custom/python3", PATH: "/usr/bin" },
      platform: "darwin",
      home: "/Users/alice",
      exists: (p) => p === "/opt/custom/python3" || p === "/usr/bin/python3",
    }),
    "/opt/custom/python3",
  );

  // Shared plugin .venv wins over PATH when PAPER_ORCHESTRA_PYTHON is unset
  const venvPy = "/Users/alice/.local/share/paper-orchestra-studio-plugin/.venv/bin/python";
  assert.equal(
    resolvePython("auto", {
      env: { PATH: "/opt/homebrew/bin" },
      platform: "darwin",
      home: "/Users/alice",
      exists: (p) => p === venvPy || p === "/opt/homebrew/bin/python3",
    }),
    venvPy,
  );

  // macOS GUI fallback picks highest Framework version when PATH is empty
  assert.equal(
    resolvePython("auto", {
      env: { PATH: "" },
      platform: "darwin",
      home: "/Users/alice",
      readdir: (dir) => (dir === "/Library/Frameworks/Python.framework/Versions" ? ["3.11", "3.14", "Current"] : []),
      exists: (p) => p === "/Library/Frameworks/Python.framework/Versions/3.14/bin/python3" || p === "/Library/Frameworks/Python.framework/Versions/3.11/bin/python3",
    }),
    "/Library/Frameworks/Python.framework/Versions/3.14/bin/python3",
  );

  // Windows venv and WinGet fallback
  assert.equal(
    resolvePython("auto", {
      env: { LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local", PATH: "" },
      platform: "win32",
      home: "C:\\Users\\alice",
      readdir: () => [],
      exists: (p) => p === "C:\\Users\\alice\\AppData\\Local\\Microsoft\\WinGet\\Links\\python.exe",
    }),
    "C:\\Users\\alice\\AppData\\Local\\Microsoft\\WinGet\\Links\\python.exe",
  );
});

test("resolveNode picks PATH or platform locations and never returns Electron execPath", () => {
  assert.equal(resolveNode("node"), "node");
  assert.equal(resolveNode("~/bin/node", { home: "/Users/alice", platform: "darwin" }), "/Users/alice/bin/node");
  assert.equal(
    resolveNode("auto", {
      env: { PATH: "" },
      platform: "darwin",
      home: "/Users/alice",
      exists: (p) => p === "/opt/homebrew/bin/node",
    }),
    "/opt/homebrew/bin/node",
  );
  assert.equal(
    resolveNode("auto", {
      env: { PATH: "" },
      platform: "linux",
      home: "/Users/alice",
      exists: () => false,
    }),
    "node",
  );
});

test("buildPythonEnv scrubs secrets, keeps hostAgent off by default, and applies overrides", () => {
  const env = buildPythonEnv(
    {
      repoDir: "~/my-po/paper-orchestra",
      outputRoot: "~/papers",
      studioApp: "/Applications/PaperOrchestra Studio.app",
      studioDataDir: "~/po-data",
    },
    {
      PAPER_ORCHESTRA_CUSTOM_FLAG: "yes",
      PO_SOME_TOKEN: "should-be-dropped",
      PO_SECRET_KEY: "should-be-dropped",
      PO_HOST_AGENT: "muse",
      PO_HOST_AGENT_STRICT: "1",
    },
    "darwin",
    "/Users/alice",
  );

  assert.equal(env.PYTHONUTF8, "1");
  assert.equal(env.PAPER_ORCHESTRA_CUSTOM_FLAG, "yes");
  assert.equal(env.PO_SOME_TOKEN, undefined);
  assert.equal(env.PO_SECRET_KEY, undefined);
  assert.equal(env.PO_HOST_AGENT, undefined);
  assert.equal(env.PO_HOST_AGENT_STRICT, undefined);
  assert.equal(env.PAPER_ORCHESTRA_PLUGIN_DATA, defaultPluginDataDir({}, "darwin", "/Users/alice"));
  assert.equal(env.PAPER_ORCHESTRA_REPO, "/Users/alice/my-po/paper-orchestra");
  assert.equal(env.PAPER_ORCHESTRA_OUTPUT_ROOT, "/Users/alice/papers");
  assert.equal(env.PAPER_ORCHESTRA_STUDIO_APP, "/Applications/PaperOrchestra Studio.app");
  assert.equal(env.PAPER_ORCHESTRA_STUDIO_DATA_DIR, "/Users/alice/po-data");

  const withAgent = buildPythonEnv({ hostAgent: "off" }, {}, "darwin", "/Users/alice");
  assert.equal(withAgent.PO_HOST_AGENT, "off");

  const bridgeEnv = buildBridgeEnv({ studioApp: "~/Studio.app" }, { PAPER_ORCHESTRA_STUDIO_DATA_DIR: "/tmp/db" }, "darwin", "/Users/alice");
  assert.equal(bridgeEnv.PAPER_ORCHESTRA_STUDIO_APP, "/Users/alice/Studio.app");
  assert.equal(bridgeEnv.PAPER_ORCHESTRA_STUDIO_DATA_DIR, "/tmp/db");
});

test("buildServerSpecs constructs valid DSH mcpManager entries with on-demand default", () => {
  const specs = buildServerSpecs(
    { python: "python3", node: "node", toolCallTimeoutMinutes: 20, startupTimeoutSeconds: 45 },
    "/repo/plugins/dsh",
    { platform: "darwin", home: "/Users/alice", env: {} },
  );

  assert.equal(specs.python.serverName, PYTHON_SERVER_NAME);
  assert.equal(specs.python.transport, "stdio");
  assert.equal(specs.python.command, "python3");
  assert.deepEqual(specs.python.args, ["/repo/plugins/dsh/server/paper_orchestra_mcp.py"]);
  assert.equal(specs.python.toolLoading, "on-demand");
  assert.equal(specs.python.toolCallTimeoutMs, 20 * 60_000);
  assert.equal(specs.python.startupTimeoutMs, 45_000);
  for (const val of Object.values(specs.python.env)) {
    assert.equal(typeof val, "string");
  }

  assert.equal(specs.bridge.serverName, BRIDGE_SERVER_NAME);
  assert.equal(specs.bridge.transport, "stdio");
  assert.equal(specs.bridge.command, "node");
  assert.deepEqual(specs.bridge.args, ["/repo/plugins/dsh/mcp/server.mjs"]);
  assert.equal(specs.bridge.toolLoading, "on-demand");
});

test("parseSkillMarkdown and createSkillProvider load all 23 bundled skills", async () => {
  const parsed = parseSkillMarkdown("---\nname: demo-skill\ndescription: >-\n  First line\n  second line\n---\n\n# Body\nHello\n");
  assert.equal(parsed.name, "demo-skill");
  assert.equal(parsed.description, "First line second line");
  assert.equal(parsed.content, "# Body\nHello");
  assert.equal(parsed.modelInvocable, true);
  assert.equal(parsed.userInvocable, true);

  const factory = createSkillProvider(PLUGIN_ROOT);
  const provider = factory({ invalidate() {} });
  assert.equal(provider.name, "paper-orchestra-studio");

  const { candidates, complete } = await provider.list({});
  assert.equal(complete, true);
  assert.equal(candidates.length, 23);
  for (const cand of candidates) {
    assert.equal(cand.rank, BUNDLED_SKILL_RANK);
    assert.equal(cand.source, "bundled");
    assert.ok(cand.description.length > 0);
  }

  const loaded = await provider.get(candidates[0], {});
  assert.ok(loaded);
  assert.ok(loaded.content.length > 20);
  assert.equal(loaded.rank, undefined);
});

test("buildGuidance and formatStatusReport reflect config and live mcpManager state", () => {
  const guidance = buildGuidance(DEFAULT_CONFIG);
  assert.match(guidance, /mcp__paper_orchestra__load_tools/);
  assert.match(guidance, /mcp__paper_orchestra_bridge__load_tools/);
  assert.match(guidance, /left sidebar/i);
  assert.match(guidance, /po_ui_snapshot/);

  const specs = buildServerSpecs({ python: "python3", node: "node" }, PLUGIN_ROOT, { env: {} });
  const report = formatStatusReport({
    config: specs.config,
    specs,
    rootDir: PLUGIN_ROOT,
    mcpServers: [
      { name: PYTHON_SERVER_NAME, status: { state: "connected", toolCount: 42 } },
      { name: BRIDGE_SERVER_NAME, status: { state: "connected", toolCount: 71 } },
    ],
  });
  assert.match(report, /PaperOrchestra Studio/);
  assert.match(report, /Left-sidebar panel: enabled/);
  assert.match(report, /connected, 42 tools/);
  assert.match(report, /connected, 71 tools/);
});

test("plugin entrypoint supports synchronous require(), strict Cordis service injection, and live UI RPC", async () => {
  const req = createRequire(import.meta.url);
  const syncPluginEntry = req("../lib/index.js");
  assert.equal(syncPluginEntry.name, PLUGIN_ID);
  assert.equal(pluginEntry.name, PLUGIN_ID);

  const registeredServers = new Map();
  const routes = new Map();
  const cleanups = [];
  const promptSections = [];
  const commands = new Map();
  let skillProviderFactory = null;

  const SERVICE_NAMES = new Set([
    "mcpManager",
    "webServer",
    "connection",
    "skills",
    "systemPrompt",
    "commands",
    "logger",
    "profileContext",
  ]);

  const tmpData = mkdtempSync(join(tmpdir(), "po-dsh-test-"));
  try {
    const services = {
      mcpManager: {
        register(name, entry) {
          registeredServers.set(name, entry);
          return () => registeredServers.delete(name);
        },
        list() {
          return Array.from(registeredServers.keys()).map((name) => ({
            name,
            status: { state: "connected" },
          }));
        },
      },
      profileContext: { name: "desktop" },
      skills: {
        registerProvider(factory) {
          skillProviderFactory = factory;
          return () => {};
        },
      },
      webServer: {
        register(route) {
          assert.equal(route.auth, "required");
          routes.set(route.path, route.handler);
          return () => routes.delete(route.path);
        },
      },
      connection: {
        requestRejection() {
          return undefined;
        },
      },
      systemPrompt: {
        getSectionOrder: () => 10100,
        section: (s) => promptSections.push(s),
      },
      commands: {
        register: (c) => commands.set(c.name, c),
      },
      logger: {
        warn() {},
      },
    };

    const makeStrictScope = (injectedDeps = []) => {
      const injected = new Set(injectedDeps);
      const base = {
        get(key) {
          return Object.hasOwn(services, key) ? services[key] : undefined;
        },
        effect(fn) {
          const res = fn();
          if (typeof res === "function") cleanups.push(res);
          return res;
        },
        inject(deps, fn) {
          fn(makeStrictScope(deps));
        },
      };
      return new Proxy(base, {
        get(target, prop, receiver) {
          if (typeof prop === "string" && SERVICE_NAMES.has(prop)) {
            if (!injected.has(prop)) {
              throw new Error(`cannot get property "${prop}" without inject`);
            }
            return services[prop];
          }
          return Reflect.get(target, prop, receiver);
        },
      });
    };

    const ctx = makeStrictScope([]);

    pluginEntry.apply(ctx, { pluginDataDir: tmpData, studioDataDir: tmpData });

    assert.deepEqual(Array.from(registeredServers.keys()).sort(), [PYTHON_SERVER_NAME, BRIDGE_SERVER_NAME]);
    const chat = new McpStdioBridge(registeredServers.get(PYTHON_SERVER_NAME));
    try {
      const catalog = await chat.request("tools/list");
      assert.equal(catalog.result.tools.length, 42);
      assert.ok(!catalog.result.tools.some((tool) => tool.name === "po_ui_snapshot"));
      const denied = await chat.request("tools/call", { name: "po_ui_snapshot", arguments: {} });
      assert.equal(denied.error.code, -32601);
      const check = await chat.request("tools/call", { name: "po_check_environment", arguments: {} });
      assert.equal(check.result.structuredContent.ok, true);
    } finally {
      chat.close();
    }
    assert.ok(skillProviderFactory);
    const listedSkills = await skillProviderFactory({}).list({});
    assert.equal(listedSkills.candidates.length, 23);
    assert.equal(promptSections.length, 1);
    assert.equal(promptSections[0].interpolate, false);
    assert.ok(commands.has("po-status"));
    assert.match(commands.get("po-status").handler().text, /Bundled skills: 23 enabled/);

    assert.deepEqual(Array.from(routes.keys()).sort(), [
      "/paper-orchestra-studio/health",
      "/paper-orchestra-studio/rpc",
      "/paper-orchestra-studio/tool-tree",
      "/paper-orchestra-studio/workbench",
    ]);

    const invokeRoute = async (path, reqOpts, peer) => {
      let statusCode = 0;
      let headers = {};
      let body = "";
      await routes.get(path)(reqOpts, {
        writeHead(code, hdrs) {
          statusCode = code;
          headers = hdrs || {};
        },
        end(data) {
          body = data ? String(data) : "";
        },
      }, peer);
      return { statusCode, headers, body };
    };

    // DSH 0.3 WebServer already admitted this Peer. Calling connection.admit
    // from the plugin scope throws inside Cordis and WebServer emits HTTP 400.
    const owner = { principal: { kind: "owner" }, signal: new AbortController().signal };
    services.connection = {
      admit() {
        throw new Error('cannot get property "connection.authentication" without inject');
      },
    };
    for (const path of routes.keys()) {
      const req = path.endsWith("/rpc")
        ? { method: "POST", body: { id: 3, method: "ping" } }
        : { method: "GET" };
      const response = await invokeRoute(path, req, owner);
      assert.equal(response.statusCode, 200, path);
      for (const invalid of [null, {}, { principal: { kind: "guest" } }, { ...owner, signal: AbortSignal.abort() }]) {
        assert.equal((await invokeRoute(path, req, invalid)).statusCode, 403, path);
      }
    }

    const snapshot = await invokeRoute("/paper-orchestra-studio/rpc", {
      method: "POST",
      body: { id: 4, method: "tools/call", params: { name: "po_ui_snapshot", arguments: { action: "snapshot" } } },
    }, owner);
    const snapshotData = JSON.parse(JSON.parse(snapshot.body).result.content[0].text);
    assert.equal(snapshotData.ok, true);
    assert.ok(Array.isArray(snapshotData.projects));

    // Older WebServer versions do not pass the third parameter.
    for (const unavailable of [undefined, {}, { admit: () => ({ rejection: 401 }) },
      { admit: () => ({ peer: { principal: { kind: "guest" } } }) }, { requestRejection: () => 403 }]) {
      services.connection = unavailable;
      assert.equal((await invokeRoute("/paper-orchestra-studio/health", { method: "GET" })).statusCode, 403);
    }
    services.connection = { admit: () => ({ peer: owner }) };
    assert.equal((await invokeRoute("/paper-orchestra-studio/health", { method: "GET" })).statusCode, 200);
    services.connection = { requestRejection: () => undefined };

    const wbRes = await invokeRoute("/paper-orchestra-studio/workbench", { method: "GET" });
    assert.equal(wbRes.statusCode, 200);
    assert.match(wbRes.headers["content-type"], /text\/html/);
    assert.match(wbRes.body, /PaperOrchestra/);

    const healthRes = await invokeRoute("/paper-orchestra-studio/health", { method: "GET" });
    assert.equal(healthRes.statusCode, 200);
    const healthPayload = JSON.parse(healthRes.body);
    assert.equal(healthPayload.ok, true);
    assert.equal(healthPayload.skillCount, 23);

    const badRpc = await invokeRoute("/paper-orchestra-studio/rpc", {
      method: "POST",
      body: { id: 1, method: "shutdown", params: {} },
    });
    assert.equal(badRpc.statusCode, 400);

    const rpcRes = await invokeRoute("/paper-orchestra-studio/rpc", {
      method: "POST",
      body: { id: 2, method: "tools/call", params: { name: "po_check_environment", arguments: {} } },
    });
    assert.equal(rpcRes.statusCode, 200);
    const rpcPayload = JSON.parse(rpcRes.body);
    assert.equal(rpcPayload.id, 2);
    assert.ok(rpcPayload.result?.content?.[0]?.text);
    const envCheck = JSON.parse(rpcPayload.result.content[0].text);
    assert.equal(envCheck.ok, true);
  } finally {
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    rmSync(tmpData, { recursive: true, force: true });
  }
});

test("McpStdioBridge tells the server about a request it no longer waits for", async () => {
  // Answers initialize, never answers the tool call, and reports what else it was sent.
  const server = `
    require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
      const { id, method, params } = JSON.parse(line);
      const send = (result, to) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: to, result }) + "\\n");
      if (method === "initialize") send({}, id);
      if (method === "notifications/cancelled") send(params, "seen");
    });`;
  const bridge = new McpStdioBridge({ command: process.execPath, args: ["-e", server] });
  try {
    await assert.rejects(bridge.request("tools/call", { name: "po_run_sop" }, 200), /timed out after 200ms/);
    const seen = await new Promise((resolve, reject) => {
      bridge._pending.set("seen", { resolve, reject, timer: setTimeout(() => reject(new Error("no cancellation")), 3000) });
    });
    assert.deepEqual(seen.result, { requestId: 2, reason: "timeout" });
  } finally {
    bridge.close();
  }
});

test("client.js registers sidebar slots, resolves dsh-app/web route URLs, and handles UI postMessage bridge", async () => {
  const clientCode = readFileSync(join(PLUGIN_ROOT, "lib", "client.js"), "utf8");
  let loaded = null;
  let effects = [];
  let refs = [];
  const listeners = new Map();
  const fetchCalls = [];
  const frameMessages = [];
  const updates = [];

  const mockReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === "function" ? init() : init, (value) => updates.push(value)],
    useRef: (init) => {
      const ref = { current: init };
      refs.push(ref);
      return ref;
    },
    useEffect: (fn) => {
      effects.push(fn);
    },
    useLayoutEffect: (fn) => effects.push(fn),
  };
  const mockWindow = {
    location: { protocol: "dsh-app:", origin: "dsh-app://app", href: "dsh-app://app/sessions/123" },
    __ModuleLoader__: {
      load(mod) {
        loaded = mod;
      },
    },
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
  };
  const mockDocument = {
    baseURI: "dsh-app://app/sessions/123",
    documentElement: { dataset: { theme: "dark" }, classList: { contains: () => true } },
  };
  const mockFetch = async (url, init) => {
    fetchCalls.push({ url, init });
    if (String(url).endsWith("/health")) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json; charset=utf-8" },
        json: async () => ({ ok: true, version: "1.7.0" }),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json; charset=utf-8" },
      text: async () => JSON.stringify({ jsonrpc: "2.0", id: 2, result: { content: [{ type: "text", text: '{"ok":true}' }] } }),
    };
  };

  const fn = new Function("window", "document", "fetch", clientCode);
  fn(mockWindow, mockDocument, mockFetch);

  assert.equal(loaded.id, PLUGIN_ID);
  const plugin = loaded.factory((id) => {
    assert.equal(id, "react");
    return mockReact;
  });
  assert.deepEqual(plugin.inject, ["slots", "locale"]);

  const registered = [];
  const ctx = {
    locale: { getSnapshot: () => ({ active: "zh-CN" }) },
    slots: {
      inject(slot, fnInject) {
        fnInject();
      },
      register(meta, component) {
        registered.push({ meta, component });
      },
    },
  };
  plugin.apply(ctx);

  const nav = registered.find((x) => x.meta.name === "sidebar.panellist");
  const main = registered.find((x) => x.meta.name === "main");
  assert.equal(nav.meta.id, "paper-orchestra-studio");
  assert.equal(nav.meta.label(), "PaperOrchestra");
  assert.equal(main.meta.key, "paper-orchestra-studio");
  assert.equal(nav.component({ size: 20 }).type, "svg");

  // 1. Desktop origin resolution (`dsh-app://app/sessions/123` -> `dsh-app://app/paper-orchestra-studio/workbench`)
  effects = [];
  refs = [];
  const treeDesktop = main.component();
  assert.equal(treeDesktop.type, "div");
  const iframeDesktop = treeDesktop.children[1].children[0];
  assert.equal(iframeDesktop.type, "iframe");
  assert.equal(iframeDesktop.props.src, "dsh-app://app/paper-orchestra-studio/workbench");

  // Run hooks and test `ui/initialize` + `tools/call` RPC forwarding
  const frameWin = {
    postMessage(msg, targetOrigin) {
      frameMessages.push({ msg, targetOrigin });
    },
  };
  refs[0].current = { contentWindow: frameWin };
  const cleanups = effects.map((eff) => eff()).filter((c) => typeof c === "function");
  const onMessage = listeners.get("message");
  assert.equal(typeof onMessage, "function");

  const origin = mockWindow.location.origin;
  const toolCall = { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "po_ui_snapshot", arguments: { action: "snapshot" } } };
  await onMessage({ source: frameWin, origin: "https://unrelated.example", data: toolCall });
  await onMessage({ source: {}, origin, data: toolCall });
  assert.equal(fetchCalls.filter((call) => call.init?.method === "POST").length, 0);

  await onMessage({
    source: frameWin,
    origin,
    data: { jsonrpc: "2.0", id: 1, method: "ui/initialize", params: { protocolVersion: "2026-01-26" } },
  });
  assert.equal(frameMessages[0].targetOrigin, origin);
  assert.equal(frameMessages[0].msg.id, 1);
  assert.equal(frameMessages[0].msg.result.protocolVersion, "2026-01-26");
  assert.equal(frameMessages[0].msg.result.hostInfo.name, "DeepSeek Harness");
  assert.ok(frameMessages[0].msg.result.hostCapabilities);
  assert.equal(frameMessages[0].msg.result.hostContext.displayMode, "fullscreen");

  await onMessage({ source: frameWin, origin, data: toolCall });
  assert.ok(fetchCalls.some((c) => c.url === "dsh-app://app/paper-orchestra-studio/rpc"));
  assert.equal(frameMessages[1].msg.id, 2);
  assert.ok(frameMessages[1].msg.result);
  assert.equal(frameMessages[1].targetOrigin, origin);

  await onMessage({ source: frameWin, origin, data: {
    ...toolCall, id: 3, params: { name: "po_open_tool_tree", arguments: { search: "latex" } },
  } });
  assert.equal(updates.at(-1), "tool-tree");
  const initialized = { source: frameWin, origin, data: { jsonrpc: "2.0", method: "ui/notifications/initialized" } };
  await onMessage(initialized);
  await onMessage(initialized);
  const inputs = frameMessages.filter(({ msg }) => msg.method === "ui/notifications/tool-input");
  assert.equal(inputs.length, 1);
  assert.deepEqual(inputs[0].msg.params.arguments, { search: "latex" });

  for (const cleanup of cleanups) cleanup();

  // 2. Web reverse-proxy resolution (`https://host/dsh/` -> `https://host/dsh/paper-orchestra-studio/workbench`)
  mockWindow.location = { protocol: "https:", origin: "https://host", href: "https://host/dsh/" };
  mockDocument.baseURI = "https://host/dsh/";
  const treeWeb = main.component();
  const iframeWeb = treeWeb.children[1].children[0];
  assert.equal(iframeWeb.props.src, "https://host/dsh/paper-orchestra-studio/workbench");
});

test("DSH plugin package manifest, cordis patch, icon, and locales are valid", () => {
  const pkg = JSON.parse(readFileSync(join(PLUGIN_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, PLUGIN_ID);
  assert.equal(pkg.exports?.["./client"], "./lib/client.js");
  assert.equal(pkg.dsh?.bundle?.patch, "./cordis.patch.yml");
  assert.equal(pkg.dsh?.client?.platform, "web");
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.scripts?.prepare, undefined);

  const patch = readFileSync(join(PLUGIN_ROOT, "cordis.patch.yml"), "utf8");
  assert.match(patch, /name:\s*dsh-paper-orchestra-studio/);

  assert.ok(existsSync(join(PLUGIN_ROOT, "icon.svg")));
  assert.ok(existsSync(join(PLUGIN_ROOT, "LICENSE")));
  assert.ok(existsSync(join(PLUGIN_ROOT, "lib", "client.js")));

  for (const lang of ["zh", "en"]) {
    const loc = JSON.parse(readFileSync(join(PLUGIN_ROOT, "locale", `${lang}.json`), "utf8"));
    assert.ok(loc.meta?.title);
    assert.ok(loc.meta?.description);
    assert.ok(loc.meta?.detail);
    assert.ok(existsSync(join(PLUGIN_ROOT, loc.meta.detail)));
  }
});
