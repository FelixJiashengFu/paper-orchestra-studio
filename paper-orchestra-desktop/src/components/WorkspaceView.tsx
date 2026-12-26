import { FileImage, ImagePlus, Settings2, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, base64ToBlobUrl, guessImageMime } from "../api";
import { confirmAction } from "../confirmAction";
import {
  OFFICIAL_PROVIDERS,
  PRESET_PROVIDERS,
  canonicalProviderId,
  isKnownTextOnlyRef,
} from "../providerCatalog";
import { fetchedModelRefs, useFetchedModels } from "../modelCatalog";
import { isAutoModelRef, providerKeys, resolveRouting } from "../autoRouting";
import {
  IMAGE_MODEL_PRESETS,
  KNOWN_TEMPLATES,
  MODEL_PRESETS,
  isJournalTemplate,
  templateLabel,
  type EnvironmentStatus,
  type Project,
} from "../types";
import { TaskModelPanel } from "./TaskModelPanel";
import { IntakeImport } from "./IntakeImport";
import { WritingDesk, type DeskActions } from "../writing/WritingDesk";
import { TemplateOptions } from "../writing/NewProject";
import "./settings.css";

interface WorkspaceViewProps extends DeskActions {
  project: Project;
  templates: string[];
  envStatus: EnvironmentStatus | null;
  onChange: (patch: Partial<Project>, preserve?: boolean) => void;
  onAddFigure: (sourcePath: string, caption: string) => Promise<void>;
  onDeleteFigure: (figureId: string) => Promise<void>;
  /** Re-run the environment check (after the task models were saved to .env). */
  onEnvUpdated: () => void | Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}

const lower = (s: string) => s.trim().toLowerCase();

export function WorkspaceView({
  project,
  templates,
  envStatus,
  onChange,
  onAddFigure,
  onDeleteFigure,
  onEnvUpdated,
  onToast,
  ...desk
}: WorkspaceViewProps) {
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [newCaption, setNewCaption] = useState("");
  const [addingFig, setAddingFig] = useState(false);
  const settings = useRef<HTMLDetailsElement>(null);
  const available = templates.length ? templates : KNOWN_TEMPLATES;
  const templateList = available.includes(project.templateName) ? available : [project.templateName, ...available];

  useEffect(() => {
    const target = desk.jump?.target;
    if (target !== "figures" && target !== "template") return;
    if (target === "template" && settings.current) settings.current.open = true;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById(target === "figures" ? "ws-add-figure" : "ws-template");
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [desk.jump]);

  // Caption edits do not change image bytes.
  const sources = JSON.stringify(project.figures.map(({ id, fileName, sourcePath }) => ({ id, fileName, sourcePath })));

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    async function loadThumbs() {
      const next: Record<string, string> = {};
      for (const fig of JSON.parse(sources) as Project["figures"]) {
        const lowerName = fig.fileName.toLowerCase();
        if (lowerName.endsWith(".pdf")) continue;
        try {
          const b64 = await api.readFileBase64(fig.sourcePath);
          if (cancelled) return;
          const url = base64ToBlobUrl(b64, guessImageMime(fig.fileName));
          createdUrls.push(url);
          next[fig.id] = url;
        } catch {
          // ignore missing local file preview
        }
      }
      if (!cancelled) {
        setPreviews(next);
      }
    }

    loadThumbs();
    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [sources]);

  async function handlePickFigure() {
    try {
      setAddingFig(true);
      const file = await api.pickFile([
        { name: "Figures", extensions: ["png", "jpg", "jpeg", "pdf"] },
      ]);
      if (!file) return;
      const name = file.split(/[\\/]/).pop()!;
      if (project.figures.some((fig) => fig.fileName.toLowerCase() === name.toLowerCase())) {
        onToast(`已经有名为「${name}」的图表。请先重命名或移除原附件。`, true);
        return;
      }
      const caption = newCaption.trim() || "Figure attached by user.";
      await onAddFigure(file, caption);
      setNewCaption("");
    } catch (error) {
      onToast(`添加附件失败：${error}`, true);
    } finally {
      setAddingFig(false);
    }
  }

  // ---- provider data from the last environment check ----------------------

  const configuredProviders = envStatus?.configuredProviders ?? [];
  const customProviders = envStatus?.customProviders ?? [];
  const autoModel = (envStatus?.autoModel ?? "").trim();

  const isCustom = (name: string) => customProviders.some((c) => lower(c) === lower(name));

  const fetchedModels = useFetchedModels();

  /** Datalist: auto, refs for configured providers, the static presets, then what the APIs listed. */
  const modelOptions = useMemo(() => {
    const out: string[] = [];
    const add = (v: string) => {
      if (v && !out.includes(v)) out.push(v);
    };
    add("auto");
    for (const name of configuredProviders) {
      if (isCustom(name)) {
        add(`${name}:`);
        continue;
      }
      const id = canonicalProviderId(name);
      const preset = PRESET_PROVIDERS.find((p) => p.id === id);
      if (preset) {
        add(preset.examplePlaceholder ? `${preset.id}:` : preset.exampleRef);
        continue;
      }
      const official = OFFICIAL_PROVIDERS.find((p) => p.id === id);
      if (official) add(`${official.id}:${official.exampleRef}`);
    }
    for (const name of customProviders) add(`${name}:`);
    MODEL_PRESETS.forEach(add);
    fetchedModelRefs(fetchedModels).forEach(add);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configuredProviders.join("|"), customProviders.join("|"), fetchedModels]);

  /** Image models: the presets, then fetched Gemini image models. */
  const imageModelOptions = useMemo(() => {
    const out: string[] = [...IMAGE_MODEL_PRESETS];
    for (const ref of fetchedModelRefs(fetchedModels)) {
      if (/image|imagen|banana/i.test(ref) && !out.includes(ref)) out.push(ref);
    }
    return out;
  }, [fetchedModels]);

  /** What auto uses without a legacy key (`_non_legacy_default`), computed by the backend. */
  const autoFallback = (envStatus?.autoFallbackModel ?? "").trim();
  const taskModels = envStatus?.taskModels ?? {};

  /** Every step the next run executes, with the model it really uses (same rules as the backend). */
  const routeSteps = resolveRouting({
    writerModel: project.writerModel,
    reflectionModel: project.reflectionModel,
    plottingModel: project.plottingModel,
    imageModel: project.imageModel,
    usePlotting: project.usePlotting,
    autoModel,
    taskModels,
    keys: providerKeys(envStatus),
    autoFallback,
    anyProviderConfigured: configuredProviders.length > 0,
  });
  /**
   * Writer / Reflection / Plotting / image models saved by earlier versions. The
   * workbench no longer shows these fields (the per-step models replace them),
   * but an explicit value still wins at run time, so it is shown with a way to clear it.
   */
  const legacyRoleModels = (
    [
      { role: "writer", label: "Writer（大纲、文献、正文）", model: project.writerModel },
      { role: "reflection", label: "Reflection（评审、润色、版式）", model: project.reflectionModel },
      { role: "plotting", label: "Plotting（绘图）", model: project.usePlotting ? project.plottingModel : "" },
      { role: "image", label: "图像模型", model: project.usePlotting ? project.imageModel : "" },
    ] as const
  ).filter((r) => !isAutoModelRef(r.model));
  /** A platform is configured but none has a default model: auto cannot start. */
  const needsDefaultModel =
    routeSteps.some((s) => s.source === "pending") && configuredProviders.length > 0;
  const providersJsonError = envStatus?.providersJsonError ?? "";

  // ---- text-only warning ----------------------------------------------------

  const textOnlyModels = useMemo(() => {
    const refs: string[] = [project.writerModel, project.reflectionModel];
    if (project.usePlotting) refs.push(project.plottingModel);
    const out: string[] = [];
    for (const ref of refs) {
      const r = ref.trim();
      if (r && isKnownTextOnlyRef(r, customProviders) && !out.includes(r)) out.push(r);
    }
    for (const step of routeSteps) {
      if (step.needsVision && step.source !== "pending" && isKnownTextOnlyRef(step.model, customProviders)) {
        if (!out.includes(step.model)) out.push(step.model);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    project.writerModel,
    project.reflectionModel,
    project.plottingModel,
    project.usePlotting,
    routeSteps.map((i) => `${i.task}=${i.model}`).join("|"),
    customProviders.join("|"),
  ]);

  return (
    <div className="ws-root">
      <WritingDesk project={project} env={envStatus} onChange={onChange} {...desk}>
        <IntakeImport project={project} templates={templateList}
          onApply={(patch) => onChange(patch, true)} onToast={onToast} />
      </WritingDesk>

      <details className="card ws-parameters" ref={settings}>
        <summary>
          <Settings2 size={17} /> 模板与生成设置
          <span>{templateLabel(project.templateName)} · {project.researchCutoff || "截至本月"}</span>
        </summary>

        <div className="ws-group">
          <h4 className="ws-group-title">模板与范围</h4>
          <div className="config-grid">
            <div className="field">
              <label htmlFor="ws-template">LaTeX 模板（会议 / 期刊）</label>
              <select
                id="ws-template"
                className="select"
                value={project.templateName}
                onChange={(e) => onChange({ templateName: e.target.value })}
              >
                <TemplateOptions templates={templateList} />
              </select>
              {isJournalTemplate(project.templateName) && (
                <p className="hint">
                  期刊模式：没有单独的 Related Work 节（文献综述写进引言），按期刊的章节、摘要字数和
                  TOC 图要求写作，审稿按该期刊审稿人的标准。
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="ws-cutoff">文献截止月份</label>
              <input
                id="ws-cutoff"
                type="month"
                className="input st-tnum"
                value={project.researchCutoff}
                onChange={(e) => onChange({ researchCutoff: e.target.value })}
                placeholder="YYYY-MM"
                aria-describedby="ws-cutoff-hint"
              />
              <p className="hint" id="ws-cutoff-hint">
                只检索指定月份之前发表的文献。留空时收录到本月（含本月）。
              </p>
            </div>
          </div>
        </div>

        <div className="ws-group">
          <h4 className="ws-group-title">分步模型</h4>
          {envStatus?.hostAgent && <p className="ws-notice">已选择订阅工具。严格订阅模式下由该工具处理写作，下面的分步设置可能不会生效。生成前会检查实际配置。</p>}
          {legacyRoleModels.length > 0 && (
            <div className="ws-notice" role="note">
              <TriangleAlert size={14} />
              <span>
                这个项目还留着旧版的整体模型设置：
                {legacyRoleModels.map((r, i) => (
                  <span key={r.role}>
                    {i > 0 && "、"}
                    {r.label} = <code>{r.model}</code>
                  </span>
                ))}
                。运行时它们会盖过下面对应的任务。{" "}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    onChange({ writerModel: "auto", reflectionModel: "auto", plottingModel: "auto", imageModel: "auto" })
                  }
                >
                  清除，只用下面的分步设置
                </button>
              </span>
            </div>
          )}
          <TaskModelPanel
            project={project}
            envStatus={envStatus}
            listId="ws-model-refs"
            imageListId="ws-image-model-refs"
            onSaved={onEnvUpdated}
            onToast={onToast}
          />
          <p className="hint ws-syntax">
            写法：<code>平台:模型名</code> 指定平台，如 <code>qwen:qwen-max</code>、
            <code>ollama:qwen2.5:14b</code>；不带前缀时按名称自动识别（claude-* → Anthropic，gpt-* → OpenAI，deepseek-* → DeepSeek，gemini-* → Gemini）。
          </p>
        </div>

        <div className="ws-group">
          <h4 className="ws-group-title">绘图</h4>
          <div className="config-grid">
            <div className="field">
              <label htmlFor="ws-plotting-toggle">自动绘图</label>
              <select
                id="ws-plotting-toggle"
                className="select"
                value={project.usePlotting ? "yes" : "no"}
                onChange={(e) => onChange({ usePlotting: e.target.value === "yes" })}
              >
                <option value="yes">允许根据记录绘图</option>
                <option value="no">关闭（仅使用下方附件图片）</option>
              </select>
            </div>

            {project.usePlotting && (
              <>
                <div className="field">
                  <label htmlFor="ws-rounds">绘图最大自修轮次</label>
                  <input
                    id="ws-rounds"
                    className="input st-tnum"
                    type="number"
                    min={1}
                    max={10}
                    value={project.plottingMaxCriticRounds}
                    onChange={(e) =>
                      onChange({
                        plottingMaxCriticRounds: Math.max(
                          1,
                          Math.min(10, Number(e.target.value) || 3)
                        ),
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <datalist id="ws-model-refs">
          {modelOptions.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <datalist id="ws-image-model-refs">
          {imageModelOptions.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>

        {needsDefaultModel && !envStatus?.hostAgent && (
          <div className="ws-notice" role="note">
            <TriangleAlert size={14} />
            <span>请在「环境与算力」中为平台选择默认模型，或设置统一的自动选择规则。</span>
          </div>
        )}

        {providersJsonError && (
          <div className="ws-notice is-danger" role="alert">
            <TriangleAlert size={14} />
            <span>
              providers.json 有误，运行会失败：{providersJsonError}。请到「环境与算力」修正。
            </span>
          </div>
        )}

        {textOnlyModels.length > 0 && (
          <div className="ws-notice" role="note">
            <TriangleAlert size={14} />
            <span>
              {textOnlyModels.map((m, i) => (
                <span key={m}>
                  {i > 0 && "、"}
                  <code>{m}</code>
                </span>
              ))}{" "}
              是纯文本模型，运行时会自动省略图片附件并跳过 VLM 版式截图评审。需要完整的视觉评审时，可为相应任务改用支持图片的模型，或在设置中配置 Claude、OpenAI、Gemini 等密钥后使用 <code>auto</code>。
            </span>
          </div>
        )}
      </details>

      <div className="card ws-attachments">
        <div className="card-title">
          <span>
            图表附件 <span className="ws-meta">{project.figures.length}</span>
          </span>
          <div className="ws-fig-actions">
            <input
              className="input"
              placeholder="可以先填写一行图注"
              aria-label="新图片的图注"
              value={newCaption}
              onChange={(e) => setNewCaption(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              id="ws-add-figure"
              disabled={addingFig}
              onClick={handlePickFigure}
            >
              <ImagePlus size={14} />
              {addingFig ? "添加中…" : "添加图片 / PDF"}
            </button>
          </div>
        </div>

        {project.figures.length === 0 ? (
          <div className="ws-fig-empty">
            <p className="hint">
              可以添加 PNG、JPG 或 PDF。生成时会从原位置复制文件，移动原图后请重新添加。
            </p>
          </div>
        ) : (
          <div className="figures-grid">
            {project.figures.map((fig) => (
              <div key={fig.id} className="figure-card">
                <div className="figure-preview">
                  {previews[fig.id] ? (
                    <img src={previews[fig.id]} alt={fig.caption || fig.fileName} />
                  ) : (
                    <div className="ws-fig-placeholder">
                      <FileImage size={24} strokeWidth={1.5} />
                      <span>{fig.fileName}</span>
                    </div>
                  )}
                </div>
                <div className="ws-fig-head">
                  <span className="ws-fig-name" title={fig.sourcePath}>
                    {fig.fileName}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm ws-fig-delete"
                    aria-label={`删除 ${fig.fileName}`}
                    title="删除"
                    onClick={async () => {
                      if (!(await confirmAction(`从这个项目移除「${fig.fileName}」和图注？原始文件会保留。`))) return;
                      try { await onDeleteFigure(fig.id); }
                      catch (error) { onToast(`移除附件失败：${error}`, true); }
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <textarea
                  className="input ws-fig-caption"
                  rows={2}
                  value={fig.caption}
                  placeholder="简要说明这张图展示了什么…"
                  aria-label={`${fig.fileName} 的图注`}
                  onChange={(e) => {
                    const caption = e.target.value;
                    onChange({ figures: project.figures.map((item) => item.id === fig.id ? { ...item, caption } : item) });
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
