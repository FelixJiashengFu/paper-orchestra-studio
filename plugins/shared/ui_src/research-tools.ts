import { esc, showToast, type ServerBridge } from "./shared-app";

// Keep selections through workbench refreshes. Do not query or upload anything on mount.
const selected = new Map<string, string>();
let query = "";
let seeds = "";
let enrich = false;
let busy = false;
let results = "";
let skillTable = "";

const lines = (s: string) => s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
export function selectPdf(item: Record<string, any>): string {
  if (!(item.pdf_path || item.pdfPath || item.has_pdf)) return "";
  return '<label><input data-evidence-id="' + esc(item.id) + '" type="checkbox" ' +
    (selected.has(item.id) ? "checked " : "") + (busy ? "disabled " : "") +
    'aria-label="核对原文 ' + esc(item.title) + '"> 核对原文</label>';
}

export function researchPanel(): string {
  const disabled = busy ? "disabled" : "";
  return `
    <div class="grid grid-2">
      <section class="card card-pad">
        <div class="field">
          <label for="evidence-query">查找原文 · ${selected.size} 篇已选</label>
          <textarea id="evidence-query" rows="2" ${disabled} placeholder="先在文献表勾选有 PDF 的条目，每行输入一组关键词">${esc(query)}</textarea>
        </div>
        <div class="btn-row">
          <button class="btn small primary" id="evidence-run" type="button" ${disabled}>定位到页</button>
          <button class="btn small" id="evidence-clear" type="button" ${disabled}>清空选择</button>
        </div>
        <p class="stat-note">本机提取文字，摘录会返回当前宿主。需人工核对语义与单位。</p>
        ${selected.size ? `<p class="stat-note">${esc([...selected.values()].join(" · "))}</p>` : ""}
      </section>
      <section class="card card-pad">
        <div class="field">
          <label for="trail-seeds">追踪共同引文 · 最多 5 个 DOI</label>
          <textarea id="trail-seeds" rows="2" ${disabled} placeholder="每行一个公开 DOI，仅向 OpenCitations 查询这些编号">${esc(seeds)}</textarea>
        </div>
        <div class="btn-row">
          <button class="btn small primary" id="trail-run" type="button" ${disabled}>查询引用与被引</button>
          <label><input id="trail-enrich" type="checkbox" ${enrich ? "checked" : ""} ${disabled}> 补查题名与撤稿提示</label>
        </div>
        <p class="stat-note">勾选补查后，种子和入选的候选 DOI 还会发给 OpenAlex。</p>
      </section>
    </div>
    ${busy ? '<div role="status" class="card card-pad">正在检索…</div>' : results ? `<section class="card card-pad" aria-live="polite"><button type="button" class="btn small" id="research-close" style="float:right">关闭结果</button>${results}</section>` : ""}
  `;
}

function passages(data: Record<string, any>): string {
  const names = new Map(data.sources.map((s: any) => [s.id, [s.id, selected.get(s.libraryId), s.name].filter(Boolean).join(" · ")]));
  const issues = data.sources.filter((s: any) => s.warning)
    .map((s: any) => '<p class="callout warning">' + esc(s.name) + ' · ' + esc(s.warning) + '</p>').join("");
  return issues + data.results.map((r: any) => '<h3>' + esc(r.query) + '</h3>' +
    (r.hits.map((h: any) => '<details open><summary>' + esc(names.get(h.source)) + ' · PDF 第 ' +
      esc(h.page) + ' 页</summary><blockquote style="white-space:pre-wrap;overflow-wrap:anywhere">' +
      esc(h.excerpt) + '</blockquote></details>').join("") || '<p>可读文字中没有命中，请检查检索词和扫描页。</p>')).join("");
}

function trail(data: Record<string, any>): string {
  const flag = (meta: any) => meta?.isRetracted || meta?.isPulled
    ? '<strong class="pill red">需核对撤稿公告</strong>'
    : meta?.isRetracted === false && meta?.isPulled === false ? "未见标记" : "未核实";
  const sources = data.seeds.map((s: any) => '<p>种子 · ' + esc(s.openAlex?.title || "") +
      ' ' + esc(s.doi) + ' · ' + flag(s.openAlex) + '</p>').join("");
  const rows = data.candidates.map((c: any) => {
    const meta = c.openAlex;
    const status = flag(meta);
    return '<tr><td>' + esc(meta?.title || "") + '<div class="mono">' + esc(c.doi) +
      '</div></td><td>' + esc(c.citedBySeeds.length) + '</td><td>' + esc(c.citesSeeds.length) +
      '</td><td>' + status + '</td></tr>';
  }).join("");
  return sources + '<h3>共同参考 ' + esc(data.sharedReferences) + ' 篇 · 同时引用多篇种子 ' + esc(data.sharedCitingPapers) +
    ' 篇</h3><p>已显示 ' + esc(data.candidates.length) + ' / ' + esc(data.candidateCount) + ' 篇候选。引用关系不能证明论断。</p>' +
    (data.partial ? '<p class="callout warning">部分请求未完成，缺失记录不能视为零引用或无撤稿。</p>' : "") +
    '<div class="table-wrap"><table><thead><tr><th>候选文献</th><th>被几篇种子引用</th><th>引用几篇种子</th><th>撤稿提示</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>';
}

export function skillPanel(): string {
  return '<section class="card card-pad"><h3>外部科研技能</h3>' +
    '<p>比对 Google DeepMind 和 K-Dense 的 18 份 SKILL.md，仅检查已知名称。脚本、宿主启用情况及数据授权需另行核实。</p>' +
    '<button class="btn small" id="discover-skills" type="button">检查本机版本</button>' + skillTable + '</section>';
}

export function bindResearch(bridge: ServerBridge, render: () => void, items: any[]): void {
  document.querySelectorAll<HTMLInputElement>("[data-evidence-id]").forEach(box => {
    box.onchange = () => {
      const id = box.dataset.evidenceId!;
      if (!box.checked) selected.delete(id);
      else if (selected.size < 24) selected.set(id, items.find(i => i.id === id)?.title || id);
      else showToast("一次最多选择 24 篇", true);
      results = "";
      render();
    };
  });
  const el = (id: string) => document.getElementById(id) as HTMLInputElement | null;
  el("evidence-query")?.addEventListener("input", e => { query = (e.target as HTMLTextAreaElement).value; });
  el("trail-seeds")?.addEventListener("input", e => { seeds = (e.target as HTMLTextAreaElement).value; });
  el("trail-enrich")?.addEventListener("change", () => { enrich = el("trail-enrich")!.checked; });
  el("evidence-clear")?.addEventListener("click", () => { selected.clear(); results = ""; render(); });
  el("research-close")?.addEventListener("click", () => { results = ""; render(); });
  async function lookup(local: boolean) {
    if (busy) return;
    if (local && (!selected.size || !lines(query).length || lines(query).length > 12))
      return showToast("请勾选 PDF 并输入 1 至 12 组关键词", true);
    if (!local && (!lines(seeds).length || lines(seeds).length > 5))
      return showToast("请输入 1 至 5 个 DOI", true);
    busy = true;
    results = "";
    render();
    try {
      results = local
        ? passages(await bridge.callTool("po_evidence_search", { library_ids: [...selected.keys()], queries: lines(query) }))
        : trail(await bridge.callTool("po_citation_trail", { dois: lines(seeds), enrich }));
    } catch (error) {
      showToast(String(error), true);
    } finally {
      busy = false;
      render();
    }
  }
  el("evidence-run")?.addEventListener("click", () => void lookup(true));
  el("trail-run")?.addEventListener("click", () => void lookup(false));
  el("discover-skills")?.addEventListener("click", async () => {
    try {
      const data = await bridge.callTool("po_custom_skills", { action: "discover" });
      const rows = (data.skills as any[]).map(s => {
        const status = s.copies.map((c: any) => esc(c.root) + " · " +
          (c.status === "match" ? "文件一致" : c.status === "different" ? "版本有差异" : "未检查")).join("<br>");
        return '<tr><td>' + esc(s.name) + '</td><td>' + (status || "未发现") + '</td><td>' +
          esc(s.studioTools.join(" / ")) + '</td></tr>';
      }).join("");
      skillTable = '<div class="table-wrap"><table><thead><tr><th>技能</th><th>本机比对</th><th>可搭配工具</th></tr></thead><tbody>' +
        rows + '</tbody></table></div>';
      render();
    } catch (error) { showToast(String(error), true); }
  });
}
