import { esc, fmtDate, type ServerBridge } from "./shared-app";
import { ANALYSIS_NODES as nodes } from "./analysis-catalog";
import { exportResult, icon } from "./studio";

type Row = Record<string, any>;
const inputs = new Map<string, Row>();
const outputs = new Map<string, Row>();
const running = new Set<string>();
let active = nodes[0];
const fields: Record<string, [string, string?]> = {
  query: ["关键词", "以空格分隔，如 perovskite stability"],
  scope: ["查找范围"],
  limit: ["最多展示"],
  folder: ["文献夹", "留空检查所有文件夹"],
  project_id: ["选择项目"],
  run_ids: ["选择 2–8 次运行"],
  text: ["正文", "粘贴 LaTeX、Markdown 或纯文本"],
  bibtex: ["BibTeX", "每条记录的开头另起一行，如 @article{smith2025,"],
  before: ["修改前", "粘贴原文"],
  after: ["修改后", "粘贴对应的修订稿"],
  table: ["数据表", "第一行写列名，其余各行用逗号、分号或制表符分隔"],
  delimiter: ["分隔符"],
  comments: ["审稿意见", "R1 | 请说明样本量\nR2 | 请补充图例"],
  responses: ["逐条回复", "R1 | 已在第 3 页说明"],
};
const captions: Record<string, string> = {
  total: "总数",
  papers: "文献",
  year: "年份",
  title: "标题",
  detail: "信息",
  kind: "来源",
  score: "分数",
  columns: "各列统计",
  matched: "匹配",
  scope: "范围",
  elapsedSeconds: "耗时 / 秒",
  status: "状态",
  terms: "主题",
  figures: "图稿",
  projects: "项目",
  runs: "运行",
  stages: "阶段",
  missing: "缺失",
  name: "检查项",
  present: "已具备",
  checks: "逐项检查",
  counts: "统计",
  scanned: "已检查",
  papersCount: "文献",
  rows: "有效行",
  duplicateRows: "重复行",
  duplicateGroups: "疑似重复组",
  issueCount: "待核对条目",
  questions: "问题",
  responses: "回复",
  items: "意见明细",
  unmatched: "未匹配回复",
  library_items: "文献",
  project_figures: "图稿",
  results: "结果",
  candidates: "重复候选",
  issues: "缺失与异常",
  template_name: "模板",
  flagged: "待复核",
  differences: "版本间差异",
  sections: "章节",
  flags: "待核对位置",
  units: "估计长度",
  hint: "建议",
  malformedCount: "列数异常",
  before: "修改前",
  after: "修改后",
  added: "新增",
  removed: "删除",
  new: "新版本",
  old: "原版本",
  changes: "变化",
  value: "数值",
  unit: "单位",
  day: "日期",
  line: "行号",
  lines: "行",
  comment: "意见",
  response: "回复",
  locator_present: "有定位线索",
  unanswered: "未回复",
  check_locator: "核对定位",
  addedLines: "新增行",
  removedLines: "删除行",
  changedBlocks: "改动块",
  differenceCount: "变化项",
  flagCount: "提示",
  sectionCount: "章节",
  missingCount: "未匹配",
  unusedCount: "未引用",
  duplicateCount: "重复键",
  citedKeys: "正文引用键",
  bibKeys: "文献键",
  duplicate: "重复",
  unused: "未引用",
  linkedReferences: "已关联文献",
  passed: "通过",
  beforeLines: "原行号",
  afterLines: "新行号",
  field: "字段",
  column: "列名",
  median: "中位数",
  mean: "平均值",
  min: "最小值",
  max: "最大值",
  distinct: "不同值",
  numeric: "数值个数",
  read: "已读",
  unread: "未读",
  succeeded: "成功",
  failed: "失败",
  running: "进行中",
  statuses: "运行状态",
  yes: "是",
  no: "否",
  fields: "字段",
  basis: "依据",
  count: "数量",
  template: "模板",
  updated_at: "更新日期",
  pdfRecorded: "已录入 PDF 路径",
  captions: "图注",
  idea: "研究想法",
  evidence: "实验记录",
  references: "文献",
  models: "模型名称",
  skippedRecords: "已跳过记录",
  activity: "活跃日期",
  years: "发表年份",
  issue: "提示",
  level: "层级",
  placeholder: "占位符",
  skipped_heading_level: "标题跳级",
  long_line: "过长行",
  stageLogCounts: "各阶段日志数",
  id: "编号",
  project_id: "所属项目",
  stamp: "更新时间",
  current_stage: "阶段",
  started_at: "开始时间",
  finished_at: "结束时间",
  writer_model: "写作模型",
  reflection_model: "审稿模型",
  use_plotting: "自动绘图",
  exit_code: "退出码",
  pdf_recorded: "PDF 路径",
  cancelled: "已取消",
  canceled: "已取消",
  completed: "已完成",
  compile: "编译",
  review: "审阅",
  writing: "撰写",
  outline: "大纲",
  literature: "文献",
  format: "排版",
  done: "完成",
  refinement: "精修",
  insert: "新增",
  delete: "删除",
  replace: "替换",
  beforeLine: "原行号",
  afterLine: "新行号",
  library: "文献",
  key: "引用键",
  term: "主题词",
  examples: "关联文献编号",
  ids: "候选编号",
  unitDelta: "长度变化",
  "Add a research question and scope.": "补充研究问题与范围。",
  "Document observations or explicit evidence gaps.": "记录实验观察，标明仍缺少的证据。",
  "Check the installed backend and target template.": "请核对后端目录与目标模板。",
  "Choose writer and reviewer model names.": "选择写作模型和审稿模型。",
  "Add captions to figures without one.": "为未标注的图稿补充图注。",
  "Link papers in the library or verify external citations separately.": "可关联文献库条目，或另行核查外部引文。",
};
function label(s: string) {
  return Object.hasOwn(captions, s) ? captions[s] : s;
}
function display(v: any): string {
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "是" : "否";
  if (Array.isArray(v)) return v.map(display).join(" · ");
  if (typeof v === "object") return JSON.stringify(v);
  return typeof v === "number" ? String(+v.toPrecision(8)) : String(v);
}
function cell(key: string, value: any): string {
  if (value == null || value === "") return "—";
  if (["started_at", "finished_at", "updated_at", "stamp"].includes(key)) return esc(fmtDate(value));
  if (["id", "project_id"].includes(key) && String(value).length > 14)
    return `<span class="mono" title="${esc(value)}">${esc(String(value).slice(0, 8))}…</span>`;
  if (key === "pdf_recorded") return value ? "已记录" : "未记录";
  if (key === "use_plotting") return value ? "开启" : "关闭";
  if (key === "stageLogCounts")
    return (
      Object.entries(value)
        .map(([k, v]) => esc(label(k)) + " " + esc(v))
        .join(" · ") || "—"
    );
  const raw = display(value);
  return esc(["status", "issue", "name", "kind", "hint", "current_stage"].includes(key) ? label(raw) : raw);
}

function table(rows: Row[]): string {
  const keys = Array.from(new Set(rows.flatMap(Object.keys)));
  return `<div class="table-wrap"><table><thead><tr>${keys.map((k) => `<th>${esc(label(k))}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${keys.map((k) => `<td>${cell(k, r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function comparison(data: Row): string {
  const runs: Row[] = data.runs;
  const keys = [
    "status",
    "current_stage",
    "elapsedSeconds",
    "writer_model",
    "reflection_model",
    "template_name",
    "use_plotting",
    "pdf_recorded",
    "exit_code",
    "started_at",
    "finished_at",
    "project_id",
    "stageLogCounts",
  ];
  const different = Object.keys(data.differences).length;
  const head = runs.map((run, i) => `<th scope="col">运行 ${i + 1} · ${cell("id", run.id)}</th>`).join("");
  const body = keys
    .map((key) => {
      const changed = Object.hasOwn(data.differences, key);
      return `<tr class="${changed ? "changed" : ""}"><th scope="row">${label(key)}${changed ? " <small>不同</small>" : ""}</th>
      ${runs.map((r) => `<td>${cell(key, r[key])}</td>`).join("")}</tr>`;
    })
    .join("");
  return `<div class="compare-head"><h3>运行对比 · ${runs.length} 次</h3>
    <label><input id="only-changes" type="checkbox" ${different ? "" : "disabled"}> 仅看差异（${different} 项）</label></div>
    <div class="table-wrap compare-wrap"><table><thead><tr><th>检查项</th>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <p class="stat-note">对比状态、阶段、耗时、模型、模板、绘图、PDF 路径记录、退出码和所属项目。时间戳与日志数仅供参考，未结束的运行不计算耗时。</p>
    <details><summary>完整编号和原始 JSON</summary><pre class="po-pre">${esc(JSON.stringify(data, null, 2))}</pre></details>`;
}

function chart(rows: Row[], key: string, value: string): string {
  const max = Math.max(1, ...rows.map((r) => +r[value] || 0));
  return `<div class="po-bars">${rows
    .slice(0, 24)
    .map(
      (r) => `<div><span>${esc(r[key])}</span>
    <i style="width:${Math.max(1, (100 * (+r[value] || 0)) / max)}%"></i><b>${esc(display(r[value]))}</b></div>`,
    )
    .join("")}</div>`;
}

function network(data: Row): string {
  const nodes: Row[] = data.nodes.slice(0, 18);
  if (!nodes.length) return '<div class="callout">没有找到可用于绘图的标题或标签。</div>';
  const positions = new Map(
    nodes.map((n, i) => {
      const angle = i * 2.399963;
      const r = 125 * Math.sqrt(i / Math.max(1, nodes.length - 1));
      return [n.term, [250 + r * 1.43 * Math.cos(angle), 160 + r * Math.sin(angle)]];
    }),
  );
  const paths = data.edges
    .map((edge: Row) => {
      const a = positions.get(edge.source),
        b = positions.get(edge.target);
      return !a || !b
        ? ""
        : `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--green)" opacity=".35" stroke-width="${Math.min(4, Math.sqrt(edge.papers))}"/>`;
    })
    .join("");
  return `<figure class="net"><svg viewBox="0 0 500 320" role="group" aria-label="题名和标签共现关系图">${paths}${nodes
    .map((n, i) => {
      const [x, y] = positions.get(n.term)!;
      return `<g role="button" tabindex="0" data-term="${i}" aria-label="${esc(n.term)} · ${n.papers} 篇" transform="translate(${x},${y})">
      <circle r="${6 + 10 * Math.sqrt(n.papers / nodes[0].papers)}" fill="${i % 3 === 0 ? "var(--amber)" : "var(--green)"}"/>
      <text y="26" text-anchor="middle">${esc(n.term.slice(0, 16))}</text></g>`;
    })
    .join(
      "",
    )}</svg><figcaption id="term-detail">最多展示 18 个高频词。连线表示同一篇文献中的共现，非引用关系。</figcaption></figure>`;
}

function resultView(data: Row): string {
  if (data.differences && Array.isArray(data.runs)) return comparison(data);
  if (data.error) return `<div class="callout error" role="alert">${esc(data.error)}</div>`;
  const metrics: string[] = [],
    details: string[] = [];
  for (const [key, v] of Object.entries(data)) {
    if (
      [
        "ok",
        "nodes",
        "edges",
        "note",
        "limited",
        "truncated",
        "ranking",
        "delimiter",
        "folder",
        "scope",
        "project_id",
        "wildcard",
      ].includes(key)
    )
      continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      const chartHTML =
        key === "activity"
          ? chart(v, "day", "total")
          : key === "years"
            ? chart(v, "year", "papers")
            : key === "sections"
              ? chart(v, "title", "units")
              : "";
      const body = typeof v[0] === "object" ? table(v) : `<p>${esc(display(v))}</p>`;
      details.push(`<section><h3>${esc(label(key))} <small>${v.length}</small></h3>${chartHTML}${body}</section>`);
    } else if (v && typeof v === "object") {
      if (Object.keys(v).length)
        details.push(
          `<section><h3>${esc(label(key))}</h3>${table(Object.entries(v).map(([k, val]) => ({ field: label(k), value: val })))}</section>`,
        );
    } else if (typeof v === "number")
      metrics.push(`<div><small>${esc(label(key))}</small><strong>${esc(display(v))}</strong></div>`);
    else if (v) details.push(`<p>${esc(label(key))} · ${esc(display(v))}</p>`);
  }
  return `<div class="lab-summary">${metrics.join("")}</div>${data.limited || data.truncated ? '<p class="callout warning">本次结果使用了数量或长度上限。</p>' : ""}
    ${data.nodes ? network(data) + table(data.nodes) : ""}${details.join("")}
    ${data.note || data.ranking ? `<p class="stat-note">${esc(data.note || data.ranking)}</p>` : ""}
    <details><summary>原始 JSON</summary><pre class="po-pre">${esc(JSON.stringify(data, null, 2))}</pre></details>`;
}

export function chooseAnalysis(id: string, hints: Row = {}) {
  const target = nodes.find((n) => n.id === id);
  if (!target) return;
  active = target;
  if (Object.keys(hints).length) {
    inputs.set(id, { ...target.exampleArgs, ...inputs.get(id), ...hints });
    outputs.delete(id);
  }
}

function controls(snapshot: Row, project: string) {
  if (!inputs.has(active.id)) inputs.set(active.id, { ...active.exampleArgs });
  const params = inputs.get(active.id)!;
  return Object.entries(params)
    .map(([key, val]) => {
      const [caption, hint] = fields[key] || [key, ""];
      const field = `id="lab-${key}" data-lab-field="${key}"`;
      const required = active.required.includes(key) ? "required" : "";
      const label = `<label for="lab-${key}">${esc(caption)}${required ? " *" : ""}</label>`;
      if (key === "run_ids")
        return `<fieldset><legend>${caption}</legend>${
          (snapshot.runs || [])
            .map(
              (r: Row) => `<label class="run-choice">
      <input type="checkbox" data-run-check value="${esc(r.id)}" ${val.includes(r.id) ? "checked" : ""}>
      ${esc(fmtDate(r.started_at))} · ${esc(captions[r.status] || r.status)} · ${esc(String(r.id).slice(0, 7))}</label>`,
            )
            .join("") || "暂无运行记录"
        }</fieldset>`;
      if (key === "project_id" || key === "scope" || key === "delimiter") {
        const options =
          key === "project_id"
            ? (snapshot.projects || []).map((p: Row) => [p.id, p.title])
            : key === "scope"
              ? [
                  ["all", "全部"],
                  ["projects", "项目"],
                  ["runs", "运行"],
                  ["library", "文献"],
                ]
              : [
                  ["auto", "自动检测"],
                  ["comma", "逗号"],
                  ["tab", "制表符"],
                  ["semicolon", "分号"],
                ];
        return `<div class="field">${label}<select ${field} ${required}>${options.map(([v, name]: string[]) => `<option value="${esc(v)}" ${(val || project) === v ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></div>`;
      }
      const line = ["query", "folder", "limit"].includes(key);
      return `<div class="field">${label}${
        line
          ? `<input ${field} ${key === "limit" ? `type="number" min="1" max="${active.id === "library_network" ? 48 : 100}"` : 'type="text"'} placeholder="${esc(hint)}" value="${esc(val)}" ${required}>`
          : `<textarea ${field} rows="6" placeholder="${esc(hint)}" ${required}>${esc(val)}</textarea>`
      }</div>`;
    })
    .join("");
}

export function renderAnalysis(snapshot: Row, project: string): string {
  const data = outputs.get(active.id),
    busy = running.has(active.id);
  return `<div class="page-head"><div><div class="eyebrow">ANALYSIS · LOCAL</div><h1>分析台</h1></div><span class="pill green">本地只读 · 无模型调用</span></div>
    <div class="lab-tabs">${nodes.map((n, i) => `<button type="button" class="chip ${n === active ? "active" : ""}" data-lab="${n.id}"><span>${String(i + 1).padStart(2, "0")}</span> ${n.title}</button>`).join("")}</div>
    <section class="card card-pad lab-view"><div class="eyebrow">${esc(active.tool)}</div><h2>${active.title}</h2><p>${active.description}</p>
    <form id="lab-form"><div class="lab-params">${controls(snapshot, project)}</div>
    <div class="btn-row"><button type="submit" class="btn primary" ${busy ? "disabled" : ""}>${busy ? "分析中…" : "运行分析"}</button>
    <button type="button" class="btn" id="lab-reset" ${busy ? "disabled" : ""}>清空</button>
    ${data?.ok ? `<button type="button" id="lab-export" class="btn">${icon("download")} 导出结果</button>` : ""}</div></form></section>
    ${data ? `<section class="card card-pad lab-results" aria-live="polite">${resultView(data)}</section>` : ""}`;
}

export function bindAnalysis(bridge: ServerBridge, redraw: () => void) {
  const form = document.querySelector<HTMLFormElement>("#lab-form");
  if (!form) return;
  const node = active;
  const params = inputs.get(node.id)!;
  const collect = () => {
    form.querySelectorAll<HTMLInputElement>("[data-lab-field]").forEach((field) => {
      params[field.dataset.labField!] = field.type === "number" ? Number(field.value) : field.value;
    });
    if ("run_ids" in params)
      params.run_ids = Array.from(
        form.querySelectorAll<HTMLInputElement>("[data-run-check]:checked"),
        (e) => e.value,
      );
  };
  form.oninput = () => {
    collect();
    outputs.delete(node.id);
    document.querySelector(".lab-results")?.remove();
    document.getElementById("lab-export")?.remove();
  };
  if (running.has(node.id)) {
    form
      .querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input,select,textarea")
      .forEach((field) => {
        field.disabled = true;
      });
  }
  document.getElementById("lab-reset")!.onclick = () => {
    inputs.delete(node.id);
    outputs.delete(node.id);
    redraw();
  };
  const save = document.getElementById("lab-export");
  if (save) save.onclick = () => exportResult(node.tool, outputs.get(node.id));
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (running.has(node.id)) return;
    collect();
    const args = { ...params };
    running.add(node.id);
    outputs.delete(node.id);
    redraw();
    try {
      const result = await bridge.callTool(node.tool, args);
      if (inputs.get(node.id) === params) outputs.set(node.id, result);
    } catch (e) {
      if (inputs.get(node.id) === params) outputs.set(node.id, { error: String(e) });
    } finally {
      running.delete(node.id);
      if (active === node && document.querySelector("#lab-form")) redraw();
    }
  };
  document.querySelectorAll<SVGGElement>("[data-term]").forEach((el) => {
    const show = () => {
      const term = outputs.get(node.id)!.nodes[Number(el.dataset.term)];
      document.getElementById("term-detail")!.textContent =
        `${term.term} · ${term.papers} 篇 · ${term.examples.join(" · ")}`;
    };
    el.onclick = show;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        show();
      }
    };
  });
}
