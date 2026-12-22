import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// Run npm ci in this directory, or supply a separate dependency directory.
const BUILD_DIR = process.env.PO_UI_BUILD_DIR || path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(BUILD_DIR, "package.json"));
const esbuild = require("esbuild");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.PO_UI_OUT_DIR || path.resolve(HERE, "../ui_dist");
fs.mkdirSync(OUT_DIR, { recursive: true });

const cssText = ["styles.css", "studio.css"]
  .map(file => fs.readFileSync(path.join(HERE, file), "utf8").replace(/\r\n?/g, "\n"))
  .join("\n");

function buildSingleHtml(entryFile, outFile, title) {
  const result = esbuild.buildSync({
    entryPoints: [path.join(HERE, entryFile)],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    nodePaths: [path.join(BUILD_DIR, "node_modules")],
  });
  const jsText = result.outputFiles[0].text.replace(/\r\n?/g, "\n");
  const safeJs = jsText.replace(/<\/script>/gi, "<\\/script>");
  const safeCss = cssText.replace(/<\/style>/gi, "<\\/style>");

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
${entryFile==="report.ts"?`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`:""}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>${safeCss}</style>
</head>
<body>
  <div id="root"><div style="padding:24px;font-family:system-ui,sans-serif;color:#58635c">正在初始化 PaperOrchestra Studio 工作台…</div></div>
${entryFile==="report.ts"?'<script type="application/json" id="po-report">__PO_REPORT_DATA__</script>':""}
  <script>${safeJs}</script>
</body>
</html>
`;

  const outPath = path.join(OUT_DIR, outFile);
  fs.writeFileSync(outPath, html, "utf8");
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > 900 * 1024) {
    throw new Error(`${outFile} exceeded 900KB limit: ${bytes} bytes`);
  }
  if (/https?:\/\/(fonts|cdn|unpkg|jsdelivr)/i.test(html)) {
    throw new Error(`${outFile} contains external CDN reference which CSP would block`);
  }
  console.log(`Built ${outFile}: ${(bytes / 1024).toFixed(1)} KB -> ${outPath}`);
}

buildSingleHtml("workbench.ts", "workbench.html", "PaperOrchestra Studio · 实时论文工作台");
buildSingleHtml("tool-tree.ts", "tool-tree.html", "PaperOrchestra Studio · 工具树地图");
buildSingleHtml("report.ts", "workspace-report.html", "PaperOrchestra Studio · 工作区报告");
