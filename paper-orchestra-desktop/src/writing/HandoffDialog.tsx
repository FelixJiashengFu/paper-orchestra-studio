import { useState } from "react";
import { templateLabel, type Project, type WorkspaceHandoff } from "../types";
import { issueHint } from "./materials";
import { Dialog } from "./Dialog";

export type ImportMode = "new" | "append" | "replace";

interface Props {
  handoff: WorkspaceHandoff;
  current: Project | null;
  onApply: (mode: ImportMode) => Promise<void>;
  onClose: () => void;
}

export function HandoffDialog({ handoff, current, onApply, onClose }: Props) {
  const [mode, setMode] = useState<ImportMode>("new");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const title = current?.title || "未命名论文";
  return (
    <Dialog title="导入写作材料" busy={busy} onClose={onClose} className="handoff-dialog">
      <strong>{handoff.title || "科研工坊导入课题"}</strong>
      <p className="hint">
        {templateLabel(handoff.recommendedTemplate) || "未指定模板"} · {handoff.figurePaths?.length ?? 0} 个附件。
        导入不会启动生成。
      </p>
      <div className="handoff-preview">
        <details><summary>研究思路（{handoff.ideaMarkdown?.length ?? 0} 字符）</summary>
          <pre tabIndex={0}>{handoff.ideaMarkdown || "没有新内容"}</pre>
        </details>
        <details><summary>实验记录（{handoff.experimentalLogMarkdown?.length ?? 0} 字符）</summary>
          <pre tabIndex={0}>{handoff.experimentalLogMarkdown || "没有新内容"}</pre>
        </details>
      </div>
      <label className="field">导入方式
        <select className="select" value={mode} disabled={busy} onChange={(e) => setMode(e.target.value as ImportMode)}>
          <option value="new">新建独立项目</option>
          {current && <option value="append">追加到当前项目</option>}
          {current && <option value="replace">替换当前项目的对应内容</option>}
        </select>
      </label>
      <p className="hint">
        {mode === "new" ? "现有项目保持不变。" :
          mode === "append" ? `追加到「${title}」的原文之后，保留题目和模板。` :
          `替换「${title}」的题目、匹配到的模板和有新内容的文字栏。替换前会保留材料版本，版本中不含题目或模板。`}
      </p>
      {error && <p className="writing-error" role="alert">{error}</p>}
      <div className="writing-actions">
        <button type="button" className="btn" disabled={busy} onClick={onClose}>取消</button>
        <button type="button" className={`btn ${mode === "replace" ? "btn-danger" : "btn-primary"}`}
          disabled={busy || (mode !== "new" && !current)}
          onClick={async () => {
            setBusy(true);
            try { await onApply(mode); onClose(); }
            catch (e) { setError(issueHint(e)); }
            finally { setBusy(false); }
          }}>{busy ? "导入中…" : mode === "new" ? "创建并导入" : mode === "append" ? "追加材料" : "确认替换"}</button>
      </div>
    </Dialog>
  );
}
