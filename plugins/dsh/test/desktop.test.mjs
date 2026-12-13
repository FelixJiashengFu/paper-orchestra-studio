// Opt-in smoke test against a built DSH 0.3 runtime. The private host, Peer,
// credential and SQLite database are created for this test only.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import * as plugin from "../lib/index.js";

const runtime = process.env.DSH_RUNTIME_ROOT;

test("Desktop authenticates the panel and loads both MCP servers through the native registry", {
  skip: !runtime && "Set DSH_RUNTIME_ROOT to a DSH 0.3 installation with node_modules",
  timeout: 60_000,
}, async (t) => {
  const require = createRequire(resolve(runtime, "package.json"));
  const load = (name) => import(pathToFileURL(require.resolve("@deepseek-ai/" + name)).href);
  const { Context } = await load("cordis");
  const ctx = new Context();
  const data = mkdtempSync(join(tmpdir(), "po-dsh-desktop-"));
  const secret = randomBytes(32).toString("base64url");
  const previous = process.env.PAPER_ORCHESTRA_DB;
  process.env.PAPER_ORCHESTRA_DB = join(data, "test.db");
  t.after(async () => {
    try {
      await ctx.fiber.dispose();
    } finally {
      if (previous === undefined) delete process.env.PAPER_ORCHESTRA_DB;
      else process.env.PAPER_ORCHESTRA_DB = previous;
      rmSync(data, { recursive: true, force: true });
    }
  });

  ctx.provide("profileContext", { name: "desktop" });
  await ctx.plugin((await load("dsh-session-data")).SessionDataService);
  for (const name of ["session-projection", "system-prompt", "tools", "tool-registry-native", "commands", "skill"]) {
    const mod = await load("dsh-" + name);
    await ctx.plugin(mod.default ?? mod);
  }
  await ctx.plugin((await load("dsh-host-webserver")).default, { host: "127.0.0.1", port: 0 });
  await ctx.plugin(await load("dsh-client-connection"));
  await ctx.plugin(await load("dsh-host-authentication-desktop"), { readSecret: () => secret });
  await ctx.plugin((await load("dsh-mcp-manager")).default);
  await ctx.plugin(plugin, { pluginDataDir: data, studioDataDir: data });
  const signal = AbortSignal.timeout(40_000);
  const base = ctx.webServer.getOrigin() + "/paper-orchestra-studio/";
  const headers = { cookie: "dsh-desktop-session=" + secret };
  for (const path of ["workbench", "tool-tree", "health", "rpc"]) {
    const unauthorized = await fetch(base + path, { signal });
    assert.equal(unauthorized.status, 401, path);
    await unauthorized.body.cancel();
  }
  for (const path of ["workbench", "tool-tree"]) {
    const response = await fetch(base + path, { headers, signal });
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /PaperOrchestra/);
  }
  const rpc = await fetch(base + "rpc", {
    signal, method: "POST", headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ id: 1, method: "tools/call", params: { name: "po_ui_snapshot", arguments: {} } }),
  });
  assert.equal(rpc.status, 200);
  assert.equal((await rpc.json()).result.structuredContent.ok, true);

  assert.deepEqual(await ctx.mcpManager.whenSettled(signal), []);
  const health = await fetch(base + "health", { headers, signal });
  assert.equal(health.status, 200);
  const servers = (await health.json()).mcpServers;
  assert.deepEqual(Object.fromEntries(servers.map(({ name, status }) => [name, status.toolCount])),
    { paper_orchestra: 42, paper_orchestra_bridge: 71 });
  const exec = { agent: {}, signal };
  const status = ctx.commands.find(exec.agent, "po-status").handler();
  assert.match(status.text, /connected, 42 tools/);
  assert.match(status.text, /connected, 71 tools/);
  const skills = await ctx.skills.list();
  assert.equal(skills.length, 23);
  for (const skill of skills) assert.ok((await ctx.skills.get(skill.name)).content);

  for (const [server, name] of [["paper_orchestra", "po_check_environment"], ["paper_orchestra_bridge", "studio_status"]]) {
    const prefix = "mcp__" + server + "__";
    const loader = ctx.tools.get(prefix + "load_tools", exec.agent);
    await loader.execute({ tools: [name] }, exec);
    const result = await ctx.tools.get(prefix + name, exec.agent).execute({}, exec);
    if (name === "po_check_environment") assert.equal(result.structuredContent.ok, true);
    else assert.equal(result.structuredContent.connected, false); // no Studio app in the test directory
  }
  const prefix = "mcp__paper_orchestra__";
  const loader = ctx.tools.get(prefix + "load_tools", exec.agent);
  await loader.execute({ tools: ["po_numeric_changes", "po_workspace_overview"] }, exec);
  const numbers = await ctx.tools.get(prefix + "po_numeric_changes", exec.agent)
    .execute({ before: "12 ms", after: "18 ms" }, exec);
  assert.equal(numbers.structuredContent.differenceCount, 2);
  const overview = await ctx.tools.get(prefix + "po_workspace_overview", exec.agent).execute({}, exec);
  assert.equal(overview.structuredContent.counts.projects, 0);
});
