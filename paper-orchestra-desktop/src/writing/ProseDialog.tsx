import { ArrowUpRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { Materials } from "../types";
import { Dialog } from "./Dialog";
import { FIELDS, type MaterialField } from "./materials";
import { reviewProse, type Cue } from "./prose";

interface Props {
  draft: Materials;
  onLocate: (cue: Cue) => void;
  onClose: () => void;
}

export function ProseDialog({ draft, onLocate, onClose }: Props) {
  const [filter, setFilter] = useState<MaterialField | "all">("all");
  const [hidden, setHidden] = useState<Set<Cue>>(new Set());
  const { ideaMarkdown, experimentalLogMarkdown } = draft;
  const { cues, more } = useMemo(() => reviewProse({
    ideaMarkdown: filter === "experimentalLogMarkdown" ? "" : ideaMarkdown,
    experimentalLogMarkdown: filter === "ideaMarkdown" ? "" : experimentalLogMarkdown,
  }), [filter, ideaMarkdown, experimentalLogMarkdown]);
  const visible = cues.filter((c) => !hidden.has(c));
  return (
    <Dialog title="推敲措辞" className="prose-dialog" onClose={onClose}>
      <p className="hint">在本机查找中英文里值得复核的表述。提示可能不适用于你的语境，原文保持不变。</p>
      <div className="prose-filter">
        <select className="select" aria-label="检查范围" value={filter}
          onChange={(e) => { setHidden(new Set()); setFilter(e.target.value as typeof filter); }}>
          <option value="all">全部材料</option>
          <option value="ideaMarkdown">研究思路</option>
          <option value="experimentalLogMarkdown">实验记录</option>
        </select>
        <span role="status">{more ? "仅展示前 80 条" : `${visible.length} 条提示`}</span>
        {hidden.size > 0 && <button className="btn btn-sm" type="button" onClick={() => setHidden(new Set())}>
          恢复已忽略的提示
        </button>}
      </div>
      {!visible.length && <p className="history-empty">{!ideaMarkdown && !experimentalLogMarkdown ?
        "先写几句话，再来检查措辞。" : "没有更多匹配的表述。数据和引文仍需对照原始材料核实。"}</p>}
      {visible.map((c) =>
        <section className="prose-cue" key={`${c.field}-${c.start}${c.label}`}>
          <h3>{c.label} <span>{FIELDS[c.field].label} · 第 {c.line} 行</span></h3>
          <blockquote>{c.before}<mark>{c.phrase}</mark>{c.after}</blockquote>
          <p>{c.help}</p>
          <div className="draft-buttons">
            <button type="button" className="btn btn-sm" onClick={() => onLocate(c)}>定位原文 <ArrowUpRight size={14}/></button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHidden(new Set(hidden).add(c))}>本次忽略</button>
          </div>
        </section>)}
    </Dialog>
  );
}
