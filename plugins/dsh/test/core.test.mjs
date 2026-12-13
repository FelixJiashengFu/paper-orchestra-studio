import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  BRIDGE_SERVER_NAME,
  DEFAULT_CONFIG,
  PLUGIN_ID,
  PYTHON_SERVER_NAME,
  buildBridgeEnv,
  buildGuidance,
  buildPythonEnv,
  buildServerSpecs,
  defaultPluginDataDir,
  expandHome,
  formatStatusReport,
  resolveNode,
  resolvePython,
} from "../lib/core.js";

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

test("buildGuidance and formatStatusReport reflect config and live mcpManager state", () => {
  const guidance = buildGuidance(DEFAULT_CONFIG);
  assert.match(guidance, /mcp__paper_orchestra__load_tools/);
  assert.match(guidance, /mcp__paper_orchestra_bridge__load_tools/);
  assert.match(guidance, /po_ui_snapshot/);

  const specs = buildServerSpecs({ python: "python3", node: "node" }, PLUGIN_ROOT, { env: {} });
  const report = formatStatusReport({
    config: specs.config,
    specs,
    rootDir: PLUGIN_ROOT,
    mcpServers: [
      { name: PYTHON_SERVER_NAME, status: { state: "connected", toolCount: 30 } },
      { name: BRIDGE_SERVER_NAME, status: { state: "connected", toolCount: 71 } },
    ],
  });
  assert.match(report, /PaperOrchestra Studio/);
  assert.match(report, /connected, 30 tools/);
  assert.match(report, /connected, 71 tools/);
});

test("DSH plugin package manifest, cordis patch, icon, and locales are valid", () => {
  const pkg = JSON.parse(readFileSync(join(PLUGIN_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, PLUGIN_ID);
  assert.equal(pkg.dsh?.bundle?.patch, "./cordis.patch.yml");
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.scripts?.prepare, undefined);

  const patch = readFileSync(join(PLUGIN_ROOT, "cordis.patch.yml"), "utf8");
  assert.match(patch, /name:\s*dsh-paper-orchestra-studio/);

  assert.ok(existsSync(join(PLUGIN_ROOT, "icon.svg")));
  assert.ok(existsSync(join(PLUGIN_ROOT, "LICENSE")));

  for (const lang of ["zh", "en"]) {
    const loc = JSON.parse(readFileSync(join(PLUGIN_ROOT, "locale", `${lang}.json`), "utf8"));
    assert.ok(loc.meta?.title);
    assert.ok(loc.meta?.description);
    assert.ok(loc.meta?.detail);
    assert.ok(existsSync(join(PLUGIN_ROOT, loc.meta.detail)));
  }
});
