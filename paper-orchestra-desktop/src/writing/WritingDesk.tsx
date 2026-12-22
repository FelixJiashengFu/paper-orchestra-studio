import {
  ArrowRight, CheckCircle2, ChevronRight, Columns2, Download, FileCheck2, History,
  Minus, Plus, ScrollText, Settings2, SpellCheck,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { EnvironmentStatus, Project, RunRecord } from "../types";
import { templateLabel } from "../types";
import { MaterialEditor, type Jump } from "./MaterialEditor";
import { prefer, remember, type MaterialField } from "./materials";
import { writingChecks, type Destination } from "./review";

type Layout = "split" | MaterialField;
const layouts = [
  { id: "split", label: "并排", icon: Columns2 },
  { id: "ideaMarkdown", label: "研究思路", icon: ScrollText },
  { id: "experimentalLogMarkdown", label: "实验记录", icon: FileCheck2 },
] as const;

export interface DeskActions {
  onNavigate: (target: Destination) => void;
  onExport: () => void;
  onHistory: () => void;
  onProse: () => void;
  onReview: () => void;
  onOpenRun: (run: RunRecord) => void;
  jump?: Jump;
  lastRun?: RunRecord;
}

interface Props extends DeskActions {
  project: Project;
  env: EnvironmentStatus | null;
  onChange: (patch: Partial<Project>, preserve?: boolean) => void;
  children: ReactNode;
}

export function WritingDesk({
  project, env, jump, lastRun, onChange, onNavigate, onReview, onOpenRun, onHistory, onProse, onExport, children,
}: Props) {
  const [layout, setLayout] = useState<Layout>(() =>
    layouts.find((item) => item.id === prefer("desk-layout"))?.id ?? "split");
  const [size, setSize] = useState(() => {
    const stored = Number(prefer("writing-size"));
    return stored >= 14 && stored <= 24 ? stored : 16;
  });
  const checks = writingChecks(project, env);
  const next = checks.find((item) => item.status === "required");
  const model = checks.find((item) => item.target === "models");
  const lastStatus = lastRun?.status;
  const hasDraft = Boolean(project.ideaMarkdown || project.experimentalLogMarkdown || project.figures.length);
  useEffect(() => {
    if (jump?.target === "ideaMarkdown" || jump?.target === "experimentalLogMarkdown") {
      const key = jump.target;
      setLayout((old) => old === "split" ? old : key);
    }
  }, [jump]);
  function zoom(delta: number) {
    setSize(size + delta);
    remember("writing-size", String(size + delta));
  }

  return (
    <section className="writing-desk" aria-label="写作材料">
      <div className="desk-context">
        <div className="desk-next">
          {next ? <ChevronRight size={17} /> : <CheckCircle2 size={17} />}
          <strong>{next ? next.label : "材料已填写"}</strong>
          <span>{next?.detail ?? model?.detail ?? "生成前检查环境和附件。"}</span>
          <button className="desk-link" type="button"
            onClick={() => next ? onNavigate(next.target) : onReview()}>
            {next ? next.action : "逐项检查"}<ArrowRight size={14} />
          </button>
        </div>
        {lastRun && <button className="desk-last-run" type="button" onClick={() => onOpenRun(lastRun)}>
          <span className="dot" />
          {lastStatus === "succeeded" ? "打开上次成果" : lastStatus === "running" ? "查看生成进度" :
            lastStatus === "failed" ? "查看失败原因" : "查看上次运行"}
          <ChevronRight size={14} />
        </button>}
      </div>
      <div className="writing-sheet">
        <div className="desk-tools">
          <div role="group" className="desk-switch" aria-label="编辑布局">
            {layouts.map(({ id, label, icon: Icon }) =>
              <button type="button" key={id} aria-pressed={layout === id}
                title={id === "split" ? "同时编辑两份材料" : "专注编辑" + label}
                onClick={() => { setLayout(id); remember("desk-layout", id); }}>
                <Icon size={14} /> {label}
              </button>)}
          </div>
          <div className="desk-operations">
            <div className="desk-font" role="group" aria-label="正文字号">
              <button type="button" aria-label="缩小字号" title="缩小字号" disabled={size <= 14}
                onClick={() => zoom(-2)}><Minus size={14} /></button>
              <span aria-live="polite">{size}</span>
              <button type="button" aria-label="放大字号" title="放大字号" disabled={size >= 24}
                onClick={() => zoom(2)}><Plus size={14} /></button>
            </div>
            {children}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onHistory} title="保留、预览和恢复写作材料">
              <History size={15} /> 版本记录
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onExport} disabled={!hasDraft}
              title="另存为可再次导入的 Markdown 填写单"><Download size={15} /> 导出材料</button>
          </div>
        </div>
        <div className="desk-pages" data-layout={layout} style={{ fontSize: size }}>
          {(["ideaMarkdown", "experimentalLogMarkdown"] as const).map((key) =>
            <div key={key} hidden={layout !== "split" && key !== layout}>
              <MaterialEditor field={key} value={project[key]} jump={layout === "split" || layout === key ? jump : undefined}
                onChange={(value, preserve) => onChange({ [key]: value }, preserve)} />
            </div>)}
        </div>
      </div>
      <div className="desk-shortcuts">
        <button type="button" className="desk-link" onClick={() => onNavigate("template")}>
          <Settings2 size={15} />{templateLabel(project.templateName)}
        </button>
        <button type="button" className="desk-link" onClick={() => onNavigate("figures")}>
          图表 {project.figures.length} · {project.usePlotting ? "允许自动绘图" : "只用附件"}
        </button>
        <button type="button" className="desk-link" onClick={() => onNavigate("models")}>
          {env?.hostAgent ? "订阅设置" : "模型设置"}
        </button>
        <button type="button" className="desk-link desk-prose" onClick={onProse} aria-haspopup="dialog">
          <SpellCheck size={16} /> 推敲措辞
        </button>
      </div>
    </section>
  );
}
