import { AlertCircle, ArrowRight, CheckCircle2, CircleHelp, Loader2, Play, RotateCw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { Project, WritingReview, WritingSelection } from "../types";
import { Dialog } from "./Dialog";
import { issueHint } from "./materials";
import { writingChecks, type Destination } from "./review";

interface Props {
  project: Project;
  busy: boolean;
  alreadyRunning: boolean;
  pendingSettings: boolean;
  onClose: () => void;
  onReview: () => Promise<WritingReview>;
  onFix: (target: Destination) => void;
  onStart: (selection: WritingSelection) => void;
}

const styles = [
  { label: "沿用原有写法", note: "" },
  { label: "自然清晰", note: "每段先说清研究者做了什么、观察到什么，再解释意义。用具体的动作和可核对的证据替代套话，保留作者的术语和语气。区分观测、推断和局限，不添加材料中没有的数据、引文或结论。" },
  { label: "精简篇幅", note: "合并重复陈述，删去不传递信息的开场句和笼统评价。优先保留研究对象、比较基准、数值、单位、不确定性、限制条件与相应引文。不要添加未经证实的内容。" },
  { label: "面向跨学科读者", note: "用研究问题串联方法和结果。专业术语第一次出现时简短解释，缩写先写全称。保留方法细节、数据、单位、引文与证据边界，不引入未提供的事实。" },
];

export function ReviewDialog({ project, busy, alreadyRunning, pendingSettings, onClose, onReview, onFix, onStart }: Props) {
  const [review, setReview] = useState<WritingReview>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [includePreferences, setIncludePreferences] = useState(true);
  const [style, setStyle] = useState(0);
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    // Avoid launching a second Python probe on a strict-mode effect replay.
    Promise.resolve().then(async () => {
      if (!live) return;
      try {
        const result = await onReview();
        if (live) setReview(result);
      } catch (e) { if (live) setError(issueHint(e)); }
    });
    return () => { live = false; };
  }, [attempt, onReview]);
  const stale = review && review.revision !== project.updatedAt;
  const items = review ? writingChecks(project, review.environment, review) : [];
  const required = items.filter((item) => item.status === "required");
  const notes = items.filter((item) => item.status === "note");
  const uncertain = pendingSettings || notes.some((item) => item.target === "models");
  const loading = !review && !error;
  return (
    <Dialog title="生成前检查" className="review-dialog" onClose={onClose} busy={busy}>
      <div className="review-main">
        <p className="review-project">{project.title || "未命名论文"}</p>
        <p className="review-status" role="status">
          {loading ? <><Loader2 className="spin" size={16} />正在本机检查材料、附件和写作环境，不会调用模型…</> :
            stale ? "材料在检查期间有变动，请重新检查。" :
            error ? "检查未完成" : required.length ? `有 ${required.length} 项需要处理，修改后再检查。` :
              notes.length ? `可以生成，还有 ${notes.length} 项值得确认。` : "本地检查通过。确认后开始生成。"}
        </p>
        {error && <p className="writing-error" role="alert">{error}</p>}
        {pendingSettings && <p className="settings-pending">以下检查及生成使用已保存的设置。未保存的更改不会带入。
          <button className="btn btn-sm" type="button" onClick={() => onFix("models")}>查看设置</button>
        </p>}
        {!stale && items.map(({ target, label, detail, action, status }) => {
          const Icon = { ok: CheckCircle2, required: AlertCircle, note: TriangleAlert, pending: CircleHelp }[status];
          return (
            <div className={`review-check review-${status}`} key={label}>
              <Icon size={18} aria-hidden="true" />
              <div>
                <strong>{label}</strong>
                {status !== "ok" && <em>{{ required: "需处理", note: "提醒", pending: "待检查" }[status]}</em>}
                <p>{detail}</p>
              </div>
              {status !== "ok" && status !== "pending" && <button type="button" className="btn btn-sm"
                onClick={() => onFix(target)} disabled={busy}>{action}<ArrowRight size={13} /></button>}
            </div>
          );
        })}
        {review && !required.length && !stale && <>
          <div className="review-instructions">
            <label>本次写作风格
              <select className="select" value={style} onChange={(e) => setStyle(Number(e.target.value))}>
                {styles.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}
              </select>
            </label>
            {styles[style].note && <p>{styles[style].note}</p>}
            <details>
              <summary>补充本次写作要求{note.trim() && "（已填写）"}</summary>
              <textarea className="input" rows={3} maxLength={1000} value={note}
                aria-label="本次写作要求" onChange={(e) => setNote(e.target.value)}
                placeholder="例如，保持第一人称复数，结果段先给出对照数据。只对本次运行有效。" />
            </details>
            {review.preferences && <>
              <label className="review-accept">
                <input type="checkbox" checked={includePreferences} onChange={(e) => setIncludePreferences(e.target.checked)} />
                本次带入全局偏好与已启用的研究记忆
              </label>
              <details>
                <summary>查看{includePreferences ? "将随材料发送" : "本次已排除"}的内容</summary>
                <pre tabIndex={0}>{review.preferences}</pre>
              </details>
            </>}
          </div>
          <p className="review-privacy">生成会使用当前材料的副本。所选模型和文献检索服务可能收到相关内容，并消耗 API 费用或订阅额度。请先移除敏感信息。</p>
          {uncertain && <label className="review-accept">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            我已核对模型配置和可能的费用
          </label>}
        </>}
      </div>
      <footer className="writing-actions">
        <button className="btn btn-ghost" type="button" onClick={onClose} disabled={busy}>返回编辑</button>
        <button className="btn" type="button" disabled={loading || busy}
          onClick={() => { setReview(undefined); setError(""); setAccepted(false); setAttempt((n) => n + 1); }}>
          <RotateCw size={14} /> 重新检查
        </button>
        {required.length && !stale ? (
          <button className="btn btn-primary" type="button" onClick={() => onFix(required[0].target)}>
            处理{required[0].label}<ArrowRight size={14} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!review || busy || alreadyRunning || stale || (uncertain && !accepted)}
            onClick={() => { if (review) onStart({
              revision: review.revision,
              preferences: includePreferences ? review.preferences : null,
              writingNote: [styles[style].note, note.trim()].filter(Boolean).join("\n"),
            }); }}>
            <Play size={14} /> {alreadyRunning ? "项目正在生成" : busy ? "启动中…" : "开始生成"}
          </button>
        )}
      </footer>
    </Dialog>
  );
}
