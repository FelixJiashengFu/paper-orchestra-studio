import { BookOpen, FilePlus2, FileText, FolderInput, ListTree, Loader2, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { KNOWN_TEMPLATES, templateLabel, type NewWritingProject, type ProjectSummary } from "../types";
import { defaultProjectName, FIELDS, issueHint, outline, prefer, type MaterialField } from "./materials";

export function TemplateOptions({ templates }: { templates: string[] }) {
  const groups = [
    { label: "期刊", items: templates.filter((t) => t.startsWith("journal-")) },
    { label: "会议", items: templates.filter((t) => !/^(journal-|math-modeling-)/.test(t)) },
    { label: "数学建模", items: templates.filter((t) => t.startsWith("math-modeling-")) },
  ];
  return <>{groups.map((g) => g.items.length ? (
    <optgroup key={g.label} label={g.label}>
      {g.items.map((t) => <option key={t} value={t}>{templateLabel(t)}</option>)}
    </optgroup>
  ) : null)}</>;
}

interface Props {
  projects: ProjectSummary[];
  templates: string[];
  onCreate: (input: NewWritingProject | "example") => Promise<void>;
  onCancel?: () => void;
  canUseExample: boolean;
  onSettings: () => void;
}

const choices = [
  { id: "outline", title: "跟着提纲写", icon: ListTree, hint: "从研究问题、对照和实际结果开始。逐项替换提示即可。" },
  { id: "blank", title: "空白文稿", icon: FileText, hint: "留两页空白，直接粘贴已有的想法和实验记录。" },
  { id: "files", title: "从文件开始", icon: FolderInput, hint: "选择 Markdown 或纯文本文件。只读取内容，原文件保持不变。" },
] as const;
type Mode = typeof choices[number]["id"];

export function NewProject({ projects, templates, onCreate, onCancel, canUseExample, onSettings }: Props) {
  const available = templates.length ? templates : KNOWN_TEMPLATES;
  const last = prefer("last-template", "cvpr2025");
  const [template, setTemplate] = useState(available.includes(last) ? last : available[0]);
  const templateName = available.includes(template) ? template : available[0];
  const [mode, setMode] = useState<Mode>("outline");
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<Partial<Record<MaterialField, File>>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const fallback = defaultProjectName(projects);

  async function submit(event: FormEvent, example = false) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (example) return await onCreate("example");
      async function material(field: MaterialField) {
        if (mode !== "files") return mode === "outline" ? outline(field) : "";
        const file = files[field];
        if (!file) return "";
        if (!/\.(md|markdown|txt)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
          throw new Error("请选择不超过 5 MB 的 .md、.markdown 或 .txt 文件。");
        }
        const value = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        if (!value.trim() || value.includes("\0")) throw new Error("文件为空或无法识别，请确认是 UTF-8 文本。");
        return value.replace(/\r\n?/g, "\n");
      }
      if (mode === "files" && !files.ideaMarkdown && !files.experimentalLogMarkdown)
        throw new Error("请至少选择一份材料，另一份可以稍后添加。");
      const [ideaMarkdown, experimentalLogMarkdown] = await Promise.all([
        material("ideaMarkdown"), material("experimentalLogMarkdown"),
      ]);
      const sourceName = mode === "files" ? files.ideaMarkdown?.name.replace(/\.[^.]+$/, "") : "";
      await onCreate({ title: title.trim() || sourceName || fallback, templateName, ideaMarkdown, experimentalLogMarkdown });
    } catch (e) {
      setError(e instanceof TypeError ? "无法读取文件，请确认文件采用 UTF-8 编码。" : issueHint(e));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  const form = (
    <form className="new-manuscript" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend className="writing-sr">新项目设置</legend>
        <label className="field" htmlFor="start-title">论文题目
          <input className="input" id="start-title" value={title} data-initial-focus
            onChange={(e) => setTitle(e.target.value)} placeholder={`可以稍后再命名，默认用「${fallback}」`} />
        </label>
        <div className="start-mode" role="group" aria-label="写作起点">
          {choices.map(({ id, title: label, icon: Icon }) =>
            <button type="button" key={id} aria-pressed={mode === id}
              onClick={() => { setMode(id); setError(""); }}><Icon size={17} />{label}</button>)}
        </div>
        <p className="hint">{choices.find((c) => c.id === mode)?.hint}</p>
        <div className="start-files" hidden={mode !== "files"}>
          {(["ideaMarkdown", "experimentalLogMarkdown"] as const).map((key) =>
            <label key={key} className="field">{FIELDS[key].label}
              <input type="file" accept=".md,.txt,.markdown" onChange={(e) => {
                const file = e.target.files?.[0];
                setFiles((prev) => ({ ...prev, [key]: file }));
              }} />
            </label>)}
        </div>
        <label className="field" htmlFor="start-template">投稿模板
          <select id="start-template" className="select" value={templateName} onChange={(e) => setTemplate(e.target.value)}>
            <TemplateOptions templates={available} />
          </select>
        </label>
        <p className="hint">{templates.length ? "还没决定投哪里？开始写作后仍能更换模板。" : "可以先在本机写作。安装后端后，再核对模板和生成环境。"}</p>
      </fieldset>
      {error && <p role="alert" className="writing-error">{error}</p>}
      <div className="writing-actions">
        {onCancel && <button className="btn btn-ghost" type="button" disabled={busy} onClick={onCancel}>取消</button>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} /> : <Plus size={16} />} {busy ? "正在创建…" : "创建项目"}
        </button>
      </div>
    </form>
  );
  if (onCancel) return form;
  return (
    <div className="writing-welcome">
      <div className="welcome-copy">
        <span className="welcome-icon"><FilePlus2 size={24} /></span>
        <h2>写下你的第一个研究问题</h2>
        <p>先在本机整理思路和实验记录。等你确认生成时，才会把材料交给所选模型。</p>
      </div>
      <div className="welcome-paper">{form}</div>
      <div className="welcome-links">
        {canUseExample && <button type="button" className="btn btn-ghost" disabled={busy}
          onClick={(e) => void submit(e, true)}><BookOpen size={16} />载入 CVPR 示例项目</button>}
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onSettings}>检查本机环境</button>
      </div>
    </div>
  );
}
