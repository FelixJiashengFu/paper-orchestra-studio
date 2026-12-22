import { esc, fmtDate, statusPillHtml } from "./shared-app";
import { icon, action, recall, remember } from "./studio";

type Row = Record<string, any>;
let focus = "",
  zoom = 1,
  labels = true,
  showStats = false;
let layout = recall("inspector", "side");

export function focusProject(id: string) {
  focus = id;
}

function plot(projects: Row[], runs: Row[], chosen: string): string {
  const n = projects.length;
  const shapes: string[] = [],
    lines: string[] = [];
  projects.forEach((p, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, n) + 0.19;
    const radius = n < 4 ? 115 : n <= 8 ? 131 : i % 2 ? 149 : 100;
    const x = 252 + Math.cos(angle) * radius * 1.23,
      y = 185 + Math.sin(angle) * radius;
    const selected = p.id === chosen;
    const related = runs.filter((r) => r.project_id === p.id);
    const r = 11 + Math.min(8, Math.sqrt(p.run_count || 0) * 3);
    const col = selected ? "var(--amber)" : "var(--green)";
    lines.push(
      `<path d="M252 185Q${(x + 252) / 2 - 14} ${(y + 185) / 2 + 16} ${x} ${y}" stroke="${col}" stroke-opacity="${selected ? 0.8 : 0.28}" fill="none" stroke-dasharray="${selected ? "none" : "3 5"}"/>`,
    );
    const planets = related
      .slice(0, 7)
      .map((run, k) => {
        const a = -Math.PI * 0.92 + (Math.PI * 1.72 * k) / Math.max(2, Math.min(7, related.length) - 1);
        const hue =
          run.status === "succeeded" ? "var(--success)" : run.status === "failed" ? "var(--red)" : "var(--amber)";
        return `<circle cx="${(r + 10) * Math.cos(a)}" cy="${(r + 10) * Math.sin(a)}" r="4.5" fill="${hue}" stroke="var(--surface)" stroke-width="1.5"><title>${esc(fmtDate(run.started_at))} · ${esc(run.status)}</title></circle>`;
      })
      .join("");
    const title = String(p.title || "未命名项目");
    const label = Array.from(title)
      .slice(0, n > 6 ? 11 : 17)
      .join("");
    const tx = x < 132 ? 14 : x > 382 ? -14 : 0;
    const ty = y > 300 ? -(r + 17) : r + 22;
    shapes.push(`<g transform="translate(${x},${y})" tabindex="0" role="button" aria-pressed="${selected}" aria-label="选择 ${esc(title)}" data-orbit="${esc(p.id)}">
      <title>${esc(title)} · ${Number(p.run_count) || 0} 次运行</title>
      <circle r="${r + 16}" fill="${col}" fill-opacity="${selected ? 0.15 : 0.055}"/>
      <circle r="${r + 10}" stroke="${col}" stroke-opacity="${selected ? 0.65 : 0.25}" fill="none"/>
      <circle r="${r}" fill="url(#${selected ? "warm-star" : "cool-star"})" stroke="${col}"/>
      <text text-anchor="middle" y="4" style="fill:#081626;font-weight:800;font-size:12px">${String(i + 1).padStart(2, "0")}</text>
      ${planets}
      ${labels ? `<text class="orbit-label" x="${tx}" y="${ty}" text-anchor="middle">${esc(label)}${title.length > label.length ? "…" : ""}</text>` : ""}
    </g>`);
  });
  return `<svg viewBox="0 0 504 374" class="orbit" role="group" aria-label="项目与最近运行的关联图" style="transform:scale(${zoom})">
    <defs>
      <radialGradient id="cool-star" cx=".32" cy=".2" r=".9"><stop stop-color="#eeffff"/><stop offset=".55" stop-color="#80d4ff"/><stop offset="1" stop-color="#407bcd"/></radialGradient>
      <radialGradient id="warm-star" cx=".32" cy=".2" r=".9"><stop stop-color="#fff4de"/><stop offset=".58" stop-color="#ffd085"/><stop offset="1" stop-color="#de8847"/></radialGradient>
      <radialGradient id="hub"><stop stop-color="var(--green)" stop-opacity=".22"/><stop offset="1" stop-color="var(--green)" stop-opacity="0"/></radialGradient>
    </defs>
    <g stroke="var(--green)" stroke-opacity=".22" fill="none">
      <path d="M32 185H472M252 12V358" stroke-dasharray="2 7"/>
      <ellipse cx="252" cy="185" rx="209" ry="169" stroke-dasharray="2 6"/>
      <ellipse cx="252" cy="185" rx="162" ry="131"/>
      <ellipse cx="252" cy="185" rx="103" ry="82" stroke-dasharray="2 6"/>
    </g>
    <circle cx="252" cy="185" r="110" fill="url(#hub)"/>
    ${lines.join("")}
    <circle cx="252" cy="185" r="40" fill="var(--surface)" stroke="var(--green)" stroke-opacity=".75"/>
    <circle cx="252" cy="185" r="46" stroke="var(--green)" stroke-opacity=".34" stroke-dasharray="1 4" stroke-width="2.5" fill="none"/>
    <text x="252" y="186" text-anchor="middle" fill="var(--ink)" font-size="23" font-weight="700">${n}</text>
    <text x="252" y="203" text-anchor="middle" fill="var(--muted)" font-size="11">项目</text>${shapes.join("")}</svg>`;
}

export function renderOrbit(snapshot: Row, selected: string): string {
  const projects: Row[] = snapshot.projects || [],
    runs: Row[] = snapshot.runs || [];
  const chosen = projects.find((p) => p.id === (focus || selected)) || projects[0];
  const recent = runs.filter((r) => r.project_id === chosen?.id);
  const page = Math.floor(Math.max(0, projects.indexOf(chosen)) / 10);
  const visible = projects.slice(page * 10, page * 10 + 10);
  const stats = [
    ["已完成", "succeeded", "var(--success)"],
    ["进行中", "running", "var(--amber)"],
    ["失败", "failed", "var(--red)"],
  ];
  const detail = showStats
    ? `<div class="inspect-body">
    <div class="eyebrow">近期运行 · ${runs.length}</div>
    <div class="signal-chart">${stats
      .map(([name, key, color]) => {
        const value = runs.filter((r) => r.status === key).length;
        return `<div><span>${name}</span><b>${value}</b></div><div class="signal-track"><i style="width:${(value * 100) / Math.max(runs.length, 1)}%;background:${color}"></i></div>`;
      })
      .join("")}</div>
    <p class="stat-note">按最近的运行记录统计。工作区总数见下方状态栏。</p>
    ${
      snapshot.offline
        ? ' <button class="btn" data-show-history>查看活动统计</button>'
        : `<button class="btn" data-lab="run_compare">对比运行 ${icon("swap")}</button>
    <button class="btn" data-lab="workspace_overview">查看全部统计</button>`
    }
    </div>`
    : chosen
      ? `<div class="inspect-body">
      <div class="eyebrow">PROJECT · ${String(projects.indexOf(chosen) + 1).padStart(2, "0")}</div>
      <h2 title="${esc(chosen.title)}">${esc(chosen.title)}</h2>
      <div class="orbit-meta"><span>模板</span><b>${esc(chosen.template_name || "未指定")}</b><span>上次更新</span><b>${esc(fmtDate(chosen.updated_at))}</b>
      <span>图稿 / 运行</span><b>${Number(chosen.figure_count) || 0} / ${Number(chosen.run_count) || 0}</b></div>
      ${recent.length ? `<div class="orbit-latest">${statusPillHtml(recent[0].status)}<small>${esc(fmtDate(recent[0].started_at))}</small></div>` : ""}
      <div class="inspect-actions">${
        snapshot.offline
          ? `<button class="btn primary" data-show-runs="${esc(chosen.id)}">查看运行记录 ${icon("arrow")}</button>`
          : `<button class="btn primary" data-open-project="${esc(chosen.id)}">打开项目 ${icon("arrow")}</button>
      <button class="btn" data-lab="project_readiness" data-project-hint="${esc(chosen.id)}">检查材料</button>`
      }</div>
    </div>`
      : `<div class="inspect-body"><h2>从一个项目开始</h2><p>建立项目后，这里会显示模板、材料和最近运行。</p>${snapshot.offline ? "" : `<button class="btn primary" data-jump="projects">项目与材料</button>`}</div>`;
  const counts = snapshot.env?.counts || {};
  return `<div class="studio-stage" data-layout="${layout === "drawer" ? "drawer" : "side"}">
    <section class="orbit-pane">
      <div class="orbit-head"><div><div class="eyebrow">WORKSPACE</div><h1>项目地图</h1></div>
        <div class="orbit-tools">${action("labels", "eye", "显示或隐藏标题")}${action("zoom-out", "minus", "缩小")}${action("zoom-reset", "reset", "复位")}${action("zoom-in", "plus", "放大")}</div>
      </div>
      <div class="orbit-view">${visible.length ? plot(visible, runs, chosen.id) : `<div class="orbit-empty">${icon("network", 52)}<h2>${snapshot.env ? "还没有项目" : "正在连接工作区"}</h2><p>${snapshot.env ? "导入研究材料后，项目和运行会在这里关联显示。" : "等待本机 MCP 返回项目和运行记录。"}</p>${snapshot.offline ? "" : `<button class="btn" data-lab="manuscript_outline">先检查稿件结构</button>`}</div>`}</div>
      <div class="orbit-foot"><span>● 项目</span><span><b>●</b> 当前选择</span><span>◌ 近期运行</span>${projects.length > 10 ? `<small>第 ${page + 1} / ${Math.ceil(projects.length / 10)} 组</small>` : ""}</div>
    </section>
    <aside class="inspector">
      <div class="inspector-switch"><button class="${showStats ? "" : "active"}" data-inspect="project">项目</button><button class="${showStats ? "active" : ""}" data-inspect="stats">统计</button>${action("dock", "inspector", "切换侧栏或底部面板")}</div>
      ${chosen && !showStats ? `<select class="focus-drop" aria-label="选择地图项目">${projects.map((p, i) => `<option value="${esc(p.id)}" ${chosen.id === p.id ? "selected" : ""}>${String(i + 1).padStart(2, "0")} · ${esc(p.title)}</option>`).join("")}</select>` : ""}
      ${detail}
    </aside>
    <div class="orbit-dock"><span><i></i> ${snapshot.offline ? "离线" : snapshot.env ? "已连接" : "连接中"}</span>
    <span>项目 <b>${esc(counts.projects ?? projects.length)}</b></span><span>运行 <b>${esc(counts.runs ?? runs.length)}</b></span>
    <span>文献 <b>${esc(counts.library_items ?? 0)}</b></span>${snapshot.offline ? `<button data-show-history>活动 ${icon("chart")}</button>` : `<button type="button" data-lab="library_network">主题图 ${icon("network", 14)}</button>`}</div>
  </div>`;
}

export function bindOrbit(redraw: () => void, onPick?: (id: string) => void) {
  const stage = document.querySelector<HTMLElement>(".studio-stage");
  if (!stage) return;
  const pick = (id: string) => {
    showStats = false;
    if (onPick) onPick(id);
    else { focus = id; redraw(); }
  };
  stage.querySelectorAll<SVGGElement>("[data-orbit]").forEach((el) => {
    el.onclick = () => pick(el.dataset.orbit!);
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick(el.dataset.orbit!);
      }
    };
  });
  const drop = stage.querySelector<HTMLSelectElement>(".focus-drop");
  if (drop) drop.onchange = () => pick(drop.value);
  stage.querySelectorAll<HTMLButtonElement>("[data-inspect]").forEach(
    (el) =>
      (el.onclick = () => {
        showStats = el.dataset.inspect === "stats";
        redraw();
      }),
  );
  document.getElementById("dock")!.onclick = () => {
    layout = layout === "drawer" ? "side" : "drawer";
    remember("inspector", layout);
    redraw();
  };
  document.getElementById("labels")!.onclick = () => {
    labels = !labels;
    redraw();
  };
  const resize = (z: number) => {
    zoom = Math.min(1.9, Math.max(0.6, z));
    const plot = stage.querySelector<SVGSVGElement>(".orbit");
    if (plot) plot.style.transform = `scale(${zoom})`;
  };
  document.getElementById("zoom-in")!.onclick = () => resize(zoom + 0.15);
  document.getElementById("zoom-out")!.onclick = () => resize(zoom - 0.15);
  document.getElementById("zoom-reset")!.onclick = () => resize(1);
}
