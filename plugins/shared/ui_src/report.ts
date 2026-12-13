import { esc, fmtDate, statusPillHtml } from "./shared-app";
import { bindOrbit, focusProject, renderOrbit } from "./orbit";
import { action, bindStudio, hostTheme, icon } from "./studio";

const el = document.getElementById("root")!;
const payload = document.getElementById("po-report")!.textContent;
type Row = Record<string, any>;
const data: Row = payload?.startsWith("{") ? JSON.parse(payload) : {};
const projects: Row[] = data.projects || [],
  runs: Row[] = data.runs || [];
const snapshot = { env: { counts: data.counts }, projects, runs, offline: true };
let project = "",
  filter = "";
const label = (id: string) => projects.find((x) => x.id === id)?.title || "其他项目";
const keys: Record<string, string> = {
  outline: "大纲",
  literature: "文献",
  writing: "撰写",
  review: "审阅",
  refinement: "精修",
  format: "排版",
  compile: "编译",
  done: "完成",
};
function bars(rows: Row[], name: string, key: string) {
  const max = Math.max(1, ...rows.map((row) => row[key]));
  return rows.length
    ? `<div class="po-bars">${rows
        .map(
          (row) => `<div><span>${esc(row[name])}</span>
    <i style="width:${(100 * Number(row[key])) / max}%"></i><b>${esc(row[key])}</b></div>`,
        )
        .join("")}</div>`
    : "<p class='stat-note'>暂无记录</p>";
}
function draw() {
  const visible = runs.filter(
    (row) => (!project || row.project_id === project) && (!filter || row.status === filter),
  );
  el.innerHTML = `<div class="po-content report">
    <header class="report-head"><div><div class="eyebrow">PAPERORCHESTRA STUDIO · ${data.example ? "DEMO" : "OFFLINE"}</div>
    <h1>${data.example ? "工作区示例" : "工作区报告"}</h1>
    <p>${data.example ? "示例数据 · 不代表实际科研结果" : data.created ? esc(fmtDate(data.created)) + " 导出 · 离线快照，仅供查看" : "此模板需要由 po_export_document 生成。"}</p></div>
    <div class="studio-cluster">${action("studio-search", "search", "查找项目", "查找")}${action("studio-look", "paint", "外观", "外观")}
    <button class="studio-icon" id="activity-jump">${icon("chart")} 活动</button></div></header>
    ${data.limited ? '<p class="callout warning">地图最多列出 60 个项目，明细最多列出最近 100 次运行。统计数字按工作区总量计算。</p>' : ""}
    ${renderOrbit(snapshot, project)}
    <section class="card card-pad" id="run-table"><div class="report-head"><h2>运行记录 · ${visible.length}</h2>
      <div class="btn-row"><select aria-label="筛选项目" id="project-choice"><option value="">全部项目</option>${projects.map((p) => `<option value="${esc(p.id)}" ${p.id === project ? "selected" : ""}>${esc(p.title)}</option>`).join("")}</select>
      <select aria-label="筛选状态" id="status-choice"><option value="">全部状态</option>${Object.keys(
        data.statuses || {},
      )
        .map((s) => `<option ${s === filter ? "selected" : ""} value="${esc(s)}">${esc(s)}</option>`)
        .join("")}</select></div></div>
      <div class="table-wrap"><table><thead><tr><th>项目</th><th>阶段</th><th>状态</th><th>开始</th><th>结束</th></tr></thead>
      <tbody>${visible
        .map(
          (
            r,
          ) => `<tr><td>${esc(label(r.project_id))}</td><td>${esc(Object.hasOwn(keys, r.current_stage) ? keys[r.current_stage] : r.current_stage)}</td>
        <td>${statusPillHtml(r.status)}</td><td>${esc(fmtDate(r.started_at))}</td><td>${esc(fmtDate(r.finished_at))}</td></tr>`,
        )
        .join("")}</tbody></table></div>
        ${visible.length ? "" : "<p>没有符合筛选条件的运行。</p>"}</section>
    <div class="grid grid-2" id="history"><section class="card card-pad"><h2>最近活跃日期</h2>${bars((data.activity || []).slice(-12), "day", "total")}</section>
    <section class="card card-pad"><h2>文献发表年份</h2>${bars((data.years || []).slice(-12), "year", "papers")}</section></div></div>`;
  bindOrbit(draw);
  const select = (id: string) => {
    project = id;
    focusProject(id);
    draw();
  };
  bindStudio(() =>
    projects.map((p) => ({
      label: p.title,
      detail: p.template_name,
      run: () => {
        select(p.id);
        window.scrollTo(0, 0);
      },
    })),
  );
  document.getElementById("project-choice")!.onchange = (e) => select((e.target as HTMLSelectElement).value);
  document.getElementById("status-choice")!.onchange = (e) => {
    filter = (e.target as HTMLSelectElement).value;
    draw();
  };
  document.querySelectorAll<HTMLButtonElement>("[data-show-runs]").forEach((b) => {
    b.onclick = () => {
      filter = "";
      select(b.dataset.showRuns!);
      document.getElementById("run-table")!.scrollIntoView();
    };
  });
  document
    .querySelectorAll<HTMLButtonElement>("#activity-jump,[data-show-history]")
    .forEach((b) => (b.onclick = () => document.getElementById("history")!.scrollIntoView()));
}
hostTheme("dark");
draw();
