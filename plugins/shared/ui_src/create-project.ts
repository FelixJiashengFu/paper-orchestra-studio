import { esc, showToast, type ServerBridge } from "./shared-app";
import { openDialog } from "./studio";

// Keep the form outside the polling root. Imports fill blanks only and never
// mutate a project until the writer submits the preview.
export function newProjectDialog(bridge: ServerBridge, templates: {name:string}[], created: (id: string) => void) {
  const venues = templates.length ? templates.map(t=>t.name) : ["cvpr2025","journal-nature"];
  const panel = openDialog("新建项目",`
    <form class="paper-create">
      <p>先在本机整理材料。创建项目不会调用写作模型。</p>
      <div class="grid grid-2">
        <div class="field"><label for="new-proj-title">论文题目</label><input id="new-proj-title" name="title" type="text" required /></div>
        <div class="field"><label for="new-proj-tpl">投稿模板</label><select id="new-proj-tpl">
          ${venues.map(t=>`<option value="${esc(t)}" ${t==="cvpr2025"?"selected":""}>${esc(t)}</option>`).join("")}
        </select></div>
      </div>
      <details class="paper-advanced">
        <summary>从本机填写单导入</summary>
        <div class="field"><label for="new-proj-file">文件完整路径（PDF、Markdown、Word 或纯文本填写单）</label>
          <input type="text" id="new-proj-file" placeholder="选择文件后复制完整路径到这里"></div>
        <button type="button" class="btn small" id="proj-intake-parse">读取并预览</button>
      </details>
      <p role="status" class="paper-feedback"></p>
      <div class="grid grid-2">
        <div class="field"><label for="new-proj-idea">研究思路</label>
          <textarea id="new-proj-idea" rows="6" placeholder="写下研究问题和验证方法，也可稍后补充。"></textarea></div>
        <div class="field"><label for="new-proj-log">实验记录</label>
          <textarea id="new-proj-log" rows="6" placeholder="记录实验条件、对照和测量值。"></textarea></div>
      </div>
      <label class="paper-plot"><input type="checkbox" id="new-proj-plot" checked> 允许自动绘图</label>
      <p role="alert" class="paper-error"></p>
      <div class="btn-row"><button type="button" id="paper-cancel" class="btn">取消</button>
        <button class="btn primary" id="proj-create-submit" type="submit">创建项目</button></div>
    </form>`);
  const field = (id:string) => panel.querySelector<HTMLInputElement>("#"+id)!;
  const title = field("new-proj-title"), template = field("new-proj-tpl");
  const idea = field("new-proj-idea"), log = field("new-proj-log"), plot = field("new-proj-plot");
  const parse = field("proj-intake-parse"), submit = field("proj-create-submit");
  const feedback = panel.querySelector<HTMLElement>(".paper-feedback")!;
  const error = panel.querySelector<HTMLElement>(".paper-error")!;
  let templatePicked = false, plotPicked = false, rounds: number | undefined;
  template.onchange=()=>{templatePicked=true;};
  plot.onchange=()=>{plotPicked=true;};
  title.focus();
  field("paper-cancel").onclick=()=>panel.close();
  parse.onclick=async()=>{
    const file = field("new-proj-file").value.trim().replace(/^"|"$/g,"");
    if (!file) { field("new-proj-file").focus(); error.textContent="请填写本机文件的完整路径。"; return; }
    parse.disabled = submit.disabled = true;
    error.textContent="";
    feedback.textContent="正在读取…";
    try {
      const result = await bridge.callTool("po_parse_intake_form", {file_path:file});
      const data = result.fields as Record<string,any>;
      if (!data) throw new Error("无法识别填写单，请核对文件中的 PO 标记。");
      const notes = ["请核对下面的文字。已有输入会保留，确认创建后才写入。"];
      if (!title.value.trim()) title.value = data.title || "";
      if (!idea.value.trim()) idea.value = data.ideaMarkdown || "";
      if (!log.value.trim()) log.value = data.experimentalLogMarkdown || "";
      if (data.template && !templatePicked) {
        const match = venues.find(t=>t.toLowerCase()===String(data.template).trim().toLowerCase());
        if (match) template.value=match;
        else notes.push("没有匹配到模板 "+String(data.template)+"，请手动选择。");
      }
      if (!plotPicked && typeof data.usePlotting === "boolean") plot.checked = data.usePlotting;
      if (typeof data.plottingMaxCriticRounds === "number") {
        rounds = data.plottingMaxCriticRounds;
        notes.push(`自动绘图最多修改 ${rounds} 轮。`);
      }
      if (Array.isArray(result.warnings)) notes.push(...result.warnings.map(String));
      feedback.textContent = notes.join(" ");
    } catch(e) {
      feedback.textContent = ""; error.textContent = String(e);
    } finally { parse.disabled = submit.disabled = false; }
  };
  panel.querySelector("form")!.onsubmit=async(e)=>{
    e.preventDefault();
    if (submit.disabled) return;
    if (!title.value.trim()) { error.textContent="请先给论文取个题目。"; title.focus(); return; }
    error.textContent="";
    const elements=Array.from(panel.querySelectorAll<HTMLInputElement>("input,textarea,button,select"));
    elements.forEach(el=>el.disabled=true);
    try {
      const result = await bridge.callTool("po_projects", {
        action:"create",title:title.value.trim(),template_name:template.value,
        idea_markdown:idea.value,experimental_log_markdown:log.value,use_plotting:plot.checked,
        ...(rounds===undefined ? {} : {plotting_max_critic_rounds:rounds}),
      });
      const id = String((result.project as any)?.id || "");
      if (!id) throw new Error("没有收到项目编号，请先刷新项目列表确认。");
      panel.close();
      created(id);
      showToast("已在本机创建项目。");
    } catch(e) {error.textContent=String(e);}
    finally {elements.forEach(el=>el.disabled=false);}
  };
}
