import { BookMarked, Clock3, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { DraftVersion, Materials, Project } from "../types";
import { Dialog } from "./Dialog";
import { FIELDS, issueHint, type MaterialField } from "./materials";

interface Props {
  project: Project;
  onKeep: (label: string) => Promise<void>;
  onRestore: (patch: Partial<Materials>) => Promise<void>;
  onClose: () => void;
}

function versionLabel(v: DraftVersion) {
  return v.label || (v.kind === "manual" ? "手动保留" : v.kind === "replace" ? "替换前" : "自动记录");
}

export function History({ project, onKeep, onRestore, onClose }: Props) {
  const [list, setList] = useState<DraftVersion[] | null>(null);
  const [selected, setSelected] = useState<number>();
  const [data, setData] = useState<Materials>();
  const [label, setLabel] = useState("");
  const [chosen, setChosen] = useState<Set<MaterialField>>(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let live = true;
    api.listDraftVersions(project.id).then((rows) => {
      if (!live) return;
      setList(rows);
      setSelected(rows[0]?.id);
    }).catch((e) => { if (live) setError(issueHint(e)); });
    return () => { live = false; };
  }, [project.id, refresh]);

  useEffect(() => {
    if (selected === undefined) return;
    let live = true;
    setData(undefined);
    setError("");
    setChosen(new Set());
    api.getDraftVersion(project.id, selected)
      .then((row) => { if (live) setData(row); })
      .catch((e) => { if (live) setError(issueHint(e)); });
    return () => { live = false; };
  }, [project.id, selected]);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(issueHint(e)); }
    finally { setBusy(false); }
  }
  const changed = [...chosen].filter((key) => data && project[key] !== data[key]);
  return (
    <Dialog title="材料版本" className="history-dialog" onClose={onClose} busy={busy}>
      <form className="history-keep" onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        void act(async () => {
          await onKeep(label.trim());
          setLabel("");
          setRefresh((x) => x + 1);
        });
      }}>
        <input className="input" placeholder="给当前版本起个名字（可选）" aria-label="版本名称" maxLength={80}
          value={label} onChange={(e) => setLabel(e.target.value)} />
        <button type="submit" className="btn" disabled={busy || (!project.ideaMarkdown && !project.experimentalLogMarkdown)}>
          <BookMarked size={15} />保留当前版本
        </button>
      </form>
      <p className="hint">保留最近 10 个手动版本和 24 个自动版本。只恢复勾选的文字，图表、模板和模型设置保持不变。</p>
      {error && <p className="writing-error" role="alert">{error}</p>}
      {!list && !error ? <p role="status">正在读取本机记录…</p> :
        list?.length === 0 ? <p className="history-empty">这里会显示编辑前的材料。开始大改前，也可以自己保留一个版本。</p> :
        list && <div className="history-content">
          <div className="history-list" role="group" aria-label="已保留的版本">
            {list.map((v) =>
              <button key={v.id} disabled={busy} type="button" aria-pressed={v.id === selected}
                onClick={() => setSelected(v.id)}>
                <strong>{versionLabel(v)}</strong>
                <span><Clock3 size={12} /> {new Date(v.createdAt).toLocaleString("zh-CN", { hour12: false })}</span>
                <span>{(v.ideaLength + v.logLength).toLocaleString()} 字符</span>
              </button>)}
          </div>
          <div className="history-preview" key={selected}>
            {data && (["ideaMarkdown", "experimentalLogMarkdown"] as const).map((key) => {
              const same = data[key] === project[key];
              return (
                <div key={key}>
                  <label>
                    <input type="checkbox" checked={chosen.has(key) && !same} disabled={same || busy}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(key);
                        else next.delete(key);
                        setChosen(next);
                      }} />
                    <strong>{FIELDS[key].label}</strong>
                    <span className="hint">{same ? "内容相同" : !data[key] ? "此版本为空，恢复将清空此栏" :
                      `当前 ${project[key].length} 字符，所选版本 ${data[key].length} 字符`}</span>
                  </label>
                  <pre tabIndex={0}>{data[key] || "（空白）"}</pre>
                  {!same && <details><summary>对照当前内容</summary><pre tabIndex={0}>{project[key] || "（空白）"}</pre></details>}
                </div>
              );
            })}
          </div>
        </div>}
      <footer className="writing-actions">
        <span className="hint">恢复前会保留当前文字。</span>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>返回</button>
        <button type="button" className="btn btn-primary" disabled={busy || changed.length === 0}
          onClick={() => void act(async () => {
            if (!data) return;
            await onRestore(Object.fromEntries(changed.map((key) => [key, data[key]])));
            onClose();
          })}>
          <RotateCcw size={14} /> 恢复所选{changed.length ? `（${changed.length}）` : ""}
        </button>
      </footer>
    </Dialog>
  );
}
