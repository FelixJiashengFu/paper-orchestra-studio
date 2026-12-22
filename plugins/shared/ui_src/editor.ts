import { esc, showToast, type ServerBridge } from "./shared-app";
import { openDialog } from "./studio";

type Row = Record<string, any>;
type Edit = { original: Row; changes: Row };
const edits = new Map<string, Edit>();
const saving = new Set<string>();
const full = new Map<string, Row>();
const fields = {
  "ep-title": "title", "ep-tpl": "template_name", "ep-writer": "writer_model",
  "ep-refl": "reflection_model", "ep-plot": "use_plotting",
  "ep-idea": "idea_markdown", "ep-log": "experimental_log_markdown",
} as const;
const materials = ["idea_markdown", "experimental_log_markdown"];

// Do not put unpublished materials in localStorage or send them merely because
// the user navigated. A pending edit retains its original revision.
export function dirty(id: string) { return edits.has(id); }
export function forget(id: string) { edits.delete(id); full.delete(id); }
export function displayed(project: Row): Row {
  const edit = edits.get(project.id);
  if (edit) return { ...edit.original, ...edit.changes };
  const loaded = full.get(project.id);
  return loaded?.updated_at === project.updated_at ? loaded : project;
}

function partial(p: Row, key: string) {
  return Array.isArray(p.preview_fields) ? p.preview_fields.includes(key) :
    String(p[key] || "").endsWith("…") && Array.from(p[key]).length === 16001;
}

function protectedField(p: Row, key: string) {
  return partial(p, key) || String(p[key] || "").includes("***REDACTED***");
}

function status(p: Row) {
  const edit = edits.get(p.id);
  if (saving.has(p.id)) return "正在保存…";
  if (!edit) return "已保存到本机";
  return edit.original.updated_at !== p.updated_at
    ? "其他窗口更新过这个项目。你的修改仍在这里，请先复制，再载入新版本。"
    : "有未保存的修改，切换页面会暂存，关闭窗口前请保存。";
}

export function editorHtml(project: Row, templates: Row[]) {
  const p = displayed(project);
  const tpl = [...new Set([p.template_name, ...templates.map(t => t.name)].filter(Boolean))];
  const clipped = materials.filter(k => partial(p, k));
  const redacted = materials.some(k => String(p[k] ?? "").includes("***REDACTED***"));
  const material = (key: string, id: string, label: string, placeholder: string) => `
    <div class="field"><label for="${id}">${label} <span class="paper-length">
      ${partial(p, key) ? "节选 · 只读" : protectedField(p, key) ? "已遮盖 · 只读" : "Markdown"}</span></label>
      <textarea id="${id}" rows="8" placeholder="${placeholder}" ${protectedField(p, key) ? "readonly" : ""}>${esc(p[key] || "")}</textarea>
    </div>`;
  return `<div class="card" id="project-paper">
    <div class="card-head"><div><h3>写作材料</h3><p id="paper-status" role="status">${esc(status(project))}</p></div>
      <div class="btn-row">
        <button class="btn small" id="paper-copy" type="button">查看文字副本</button>
        <button class="btn small" id="paper-revert" type="button">放弃修改</button>
        <button class="btn primary" id="ep-save" type="button">保存修改</button>
      </div>
    </div>
    <div class="card-body">
      <fieldset class="paper-fields" id="paper-fields" ${saving.has(p.id) ? "disabled" : ""}>
        <div class="grid grid-2">
          <div class="field"><label for="ep-title">论文题目</label><input type="text" id="ep-title" value="${esc(p.title || "")}"></div>
          <div class="field"><label for="ep-tpl">投稿模板</label>
            <input type="text" id="ep-tpl" list="paper-venues" value="${esc(p.template_name || "")}">
            <datalist id="paper-venues">${tpl.map(t => `<option value="${esc(t)}"></option>`).join("")}</datalist>
          </div>
        </div>
        ${clipped.length ? `<div class="paper-notice">长材料仅显示节选。修改题目不会覆盖原文。
          <button type="button" id="paper-load" class="btn small">载入全文后编辑</button></div>` : ""}
        ${redacted ? '<div class="paper-notice">已遮盖的文字仅供预览。请用桌面应用编辑原文。</div>' : ""}
        <div class="grid grid-2">
          ${material("idea_markdown","ep-idea","研究思路","你要回答什么问题？用什么方法验证？")}
          ${material("experimental_log_markdown","ep-log","实验记录","记录材料、对照、测量值和单位。")}
        </div>
        <details class="paper-advanced">
          <summary>写作模型和绘图</summary>
          <div class="grid grid-2">
            <div class="field"><label for="ep-writer">写作模型</label><input type="text" id="ep-writer" value="${esc(p.writer_model || "auto")}"></div>
            <div class="field"><label for="ep-refl">审阅模型</label><input type="text" id="ep-refl" value="${esc(p.reflection_model || "auto")}"></div>
          </div>
          <label><input type="checkbox" id="ep-plot" ${p.use_plotting ? "checked" : ""}> 允许自动绘图</label>
        </details>
      </fieldset>
      <div class="btn-row">
        <button class="btn" data-lab="project_readiness" data-project-hint="${esc(p.id)}" type="button">检查已保存的材料</button>
        <button class="btn" id="ep-add-fig" type="button">添加图表</button>
        <button class="btn primary" id="proj-start-run" type="button">检查并生成</button>
        <button class="btn danger small" id="proj-delete" type="button">删除项目</button>
      </div>`;
}

export function bindEditor(project: Row | null, bridge: ServerBridge, render: () => void,
  refresh: (silent: boolean) => Promise<void>, current: () => Row | null) {
  if (!project || !document.getElementById("project-paper")) return;
  const id = project.id;
  const original = edits.get(id)?.original || displayed(project);
  const byId = <T extends HTMLElement = HTMLButtonElement>(key: string) => document.getElementById(key) as T;
  function update() {
    if (current()?.id !== id || !byId("paper-fields")) return;
    const busy = saving.has(id);
    const edited = edits.get(id);
    byId("paper-status").textContent = status(current()!);
    byId("ep-save").disabled = busy || !edited || edited.original.updated_at !== current()?.updated_at;
    byId("paper-revert").disabled = busy || !edited;
    byId<HTMLFieldSetElement>("paper-fields").disabled = busy;
    if (byId("paper-load")) byId("paper-load").disabled = busy || Boolean(edited);
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "#proj-start-run,#ep-add-fig,#proj-delete,[data-save-cap],[data-del-fig],#project-paper [data-lab]")) {
      button.disabled = Boolean(edited) || busy;
      button.title = edited ? "请先保存或放弃当前修改" : "";
    }
  }
  for (const [key, field] of Object.entries(fields)) {
    const input = byId<HTMLInputElement>(key);
    if (protectedField(original, field)) input.readOnly = true;
    input.oninput = () => {
      if (input.readOnly || saving.has(id)) return;
      const changes = { ...edits.get(id)?.changes };
      const val = input.type === "checkbox" ? input.checked : input.value;
      const prior = input.type === "checkbox" ? Boolean(original[field]) : String(original[field] ?? "").replace(/\r\n?/g,"\n");
      if (val === prior) delete changes[field];
      else changes[field] = val;
      if (Object.keys(changes).length) edits.set(id, { original, changes });
      else edits.delete(id);
      update();
    };
  }
  byId("ep-save").onclick = async () => {
    const edit = edits.get(id);
    if (!edit || saving.has(id)) return;
    if ("title" in edit.changes && !edit.changes.title.trim()) return showToast("请填写论文题目。", true);
    if ("template_name" in edit.changes && !edit.changes.template_name.trim()) return showToast("请填写投稿模板。", true);
    saving.add(id);
    update();
    try {
      const response = await bridge.callTool("po_projects", {
        action: "update", project_id: id, expected_updated_at: edit.original.updated_at, ...edit.changes,
      });
      forget(id);
      if (current()?.id === id && response.project) Object.assign(current()!, response.project, {preview_fields: []});
      showToast("修改已保存。");
      await refresh(true);
    } catch (error) {
      showToast(/conflict/i.test(String(error)) ? "项目已在其他窗口修改，已保留你的文字。请复制后重新载入。" : String(error), true);
      if (/conflict/i.test(String(error))) await refresh(true);
    } finally {
      saving.delete(id);
      update();
    }
  };
  byId("paper-revert").onclick = () => {
    const dialog = openDialog("放弃未保存的修改？",
      '<p>将重新读取已保存在本机的版本。</p><div class="btn-row"><button class="btn" id="paper-back">继续编辑</button><button class="btn danger" id="paper-discard">放弃修改</button></div>');
    byId("paper-back").onclick = () => dialog.close();
    byId("paper-discard").onclick = () => { forget(id); dialog.close(); render(); void refresh(true); };
  };
  byId("paper-copy").onclick = () => {
    const p = displayed(project);
    const text = [p.title, p.template_name, ...materials.map(k => p[k])].join("\n\n");
    const panel = openDialog("当前文字副本", `<p>按 Ctrl+C 或 ⌘C 复制。只读节选请先载入全文。</p>
      <textarea rows="14" aria-label="可复制的文字" readonly>${esc(text)}</textarea>`);
    panel.querySelector("textarea")?.select();
  };
  if (byId("paper-load")) byId("paper-load").onclick = async () => {
    if (edits.has(id)) return;
    saving.add(id);
    update();
    try {
      const response = await bridge.callTool("po_projects", { action: "get", project_id: id });
      const row = response.project as Row;
      if (!row || row.id !== id || row.updated_at !== project.updated_at)
        throw new Error("项目已更新，请刷新后再载入全文。");
      for (const field of materials) {
        if (typeof row[field] !== "string" || (partial(project,field) && (
          row[field].includes("***REDACTED***") || row[field] === project[field] ||
          (project.field_lengths && Array.from(row[field]).length !== project.field_lengths[field])
        ))) throw new Error("宿主未返回完整原文。请使用桌面应用编辑。");
      }
      full.clear();
      full.set(id, { ...row, preview_fields: [] });
      showToast("已载入全文。");
    } catch (e) { showToast(String(e), true); }
    finally {
      saving.delete(id);
      if (current()?.id === id) render();
    }
  };
  update();
}

window.addEventListener("beforeunload", (event) => {
  if (edits.size) { event.preventDefault(); event.returnValue = ""; }
});
