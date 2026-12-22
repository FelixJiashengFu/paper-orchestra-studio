import type { EnvironmentStatus, Project, WritingReview } from "../types";
import { templateLabel } from "../types.ts";
import { FIELDS, materialStatus, type MaterialField } from "./materials.ts";

export type Destination = MaterialField | "template" | "figures" | "local" | "models" | "models-custom" | "scholar";
export type ReviewStatus = "ok" | "required" | "note" | "pending";
export interface CheckItem {
  target: Destination;
  label: string;
  detail: string;
  action: string;
  status: ReviewStatus;
}

export const AGENTS: Record<string, string> = {
  auto: "自动选择本机 CLI",
  "claude-code": "Claude Code", codex: "Codex", antigravity: "Antigravity",
  qoder: "Qoder", codebuddy: "CodeBuddy / WorkBuddy", muse: "Muse",
  custom: "自定义 CLI",
};

const modelIssues: Record<string, string> = {
  noProvider: "还没有可用的模型配置。选择本机订阅、模型平台或本地服务。",
  unknownAgent: "未识别订阅工具。请检查模型服务中的订阅设置。",
  missingCli: "找不到指定的订阅工具。请安装对应 CLI 并登录，或更换模型。",
  credentials: "部分写作步骤缺少密钥或可用模型。请核对平台和分步设置。",
  dependencies: "当前 Python 缺少后端依赖。选择已安装依赖的虚拟环境，或运行后端安装脚本。",
  configuration: "无法读取模型配置。请核对模型名称和 providers.json。",
};

export function checkText(project: Project, field: MaterialField): CheckItem {
  const text = project[field];
  const label = FIELDS[field].label;
  const status = materialStatus(text);
  const info = {
    empty: field === "ideaMarkdown" ? "先写下研究问题和打算怎样验证。" : "补充实验条件、对照和实际观察。",
    prompt: "替换或删除文中的【待填】提示，避免把提纲当成研究材料。",
    outline: "只有标题，还需要补充内容。",
    ready: `已填写 ${text.length.toLocaleString()} 字符`,
  };
  return { target: field, label, detail: info[status], action: status === "ready" ? "编辑" : "去填写",
    status: status === "ready" ? "ok" : status === "outline" ? "note" : "required" };
}

function modelCheck(env: EnvironmentStatus | null, review?: WritingReview): CheckItem {
  const model = review?.model;
  const base = { target: "models" as Destination, label: "写作模型", action: "配置模型" };
  if (env?.providersJsonError) return { ...base, target: "models-custom", status: "required",
    detail: "providers.json 无法解析。请在自定义平台中检查格式。" };
  if (model?.status === "configured") {
    if (model.autoFallback) return { ...base, status: "note",
      detail: "未找到可用的订阅 CLI。自动选择将回退到其他模型配置，可能产生 API 费用。" };
    if (model.agent) return { ...base, status: "ok",
      detail: `${AGENTS[model.agent] || "订阅 CLI"} 已找到，${model.strict ? "使用订阅额度" : "指定的模型仍可能走 API"}。请确认已登录。` };
    return { ...base, status: "ok", detail: "本地配置检查通过，未测试连接或剩余额度。" };
  }
  if (model && modelIssues[model.status]) {
    const deps = model.status === "dependencies";
    return { ...base, status: "required", detail: modelIssues[model.status],
      target: deps ? "local" : "models", action: deps ? "检查 Python" : base.action };
  }
  if (model?.status === "legacy" || model?.status === "unavailable") {
    return { ...base, status: "note", detail: model.status === "legacy"
      ? "当前后端没有模型预检工具。请自行确认模型配置，或更新后端。"
      : "未能完成本地模型检查。请确认配置，或重新检查。" };
  }
  const host = env?.hostAgent && AGENTS[env.hostAgent];
  const configured = Boolean(env?.configuredProviders?.length || env?.hasOpenaiKey ||
    env?.hasGeminiKey || env?.hasAnthropicKey || env?.hasVertexAi || env?.hasDeepseekKey);
  return { ...base, status: "pending", detail: host ? `已选择 ${host}，生成前检查安装情况。` :
    configured ? "已填入平台配置，生成前检查模型。" : "生成前检查本机订阅、本地模型或平台密钥。" };
}

export function writingChecks(project: Project, env: EnvironmentStatus | null, review?: WritingReview): CheckItem[] {
  const checks = [checkText(project, "ideaMarkdown"), checkText(project, "experimentalLogMarkdown")];
  const figures = project.figures;
  const missing = review?.missingFigures ?? [];
  const duplicate = review?.duplicateFigures ?? figures.filter((fig, i) =>
    figures.slice(0, i).some((other) => other.fileName.toLowerCase() === fig.fileName.toLowerCase())
  ).map((f) => f.fileName);
  const figureIssues = [
    missing.length ? "找不到原文件，请重新添加 " + missing.join("、") : "",
    duplicate.length ? "文件同名，请改名后重新添加 " + duplicate.join("、") : "",
  ].filter(Boolean);
  const noFigures = !project.usePlotting && figures.length === 0;
  checks.push({ target: "figures", label: "图表", action: "查看图表",
    status: figureIssues.length ? "required" : noFigures ? "note" : "ok",
    detail: figureIssues.join("。") || (noFigures ? "未提供附图，自动绘图已关闭。可继续生成，排版可能受影响。" :
      `${figures.length} 个附件，${project.usePlotting ? "已开启自动绘图" : "仅使用附图"}`) });

  const localProblem = !env ? "" : env.offlineHint ||
    (!env.cliScriptExists ? "请选择包含 paper_writing_cli.py 的后端目录。" :
    !env.pythonExists ? "请选择后端虚拟环境中的 Python。" :
    review?.outputConflict ? "输出位置不是有效的文件夹，请选择其他目录。" : "");
  checks.push({ target: "local", label: "本地环境", action: "检查路径",
    status: !env ? "pending" : localProblem ? "required" : "ok",
    detail: !env ? "等待检测 Python 和后端目录。" : localProblem || "已找到 Python 和写作程序。" });
  const complete = review?.templateComplete ?? env?.templates.includes(project.templateName);
  checks.push({ target: "template", label: "投稿模板", action: "换模板",
    status: !env?.cliScriptExists ? "pending" : complete ? "ok" : "required",
    detail: templateLabel(project.templateName) + (!env?.cliScriptExists ? "，待检测" :
      complete ? "" : " 的模板文件不完整，请选择已安装的模板。") });
  checks.push(modelCheck(env, review));
  const missingTex = [!env?.pdflatexAvailable && "pdfLaTeX", !env?.bibtexAvailable && "BibTeX"].filter(Boolean);
  checks.push({ target: "local", label: "PDF 编译", action: "检查环境",
    status: !env ? "pending" : missingTex.length ? "note" : "ok",
    detail: !env ? "等待检测。" : missingTex.length ? `未找到 ${missingTex.join("、")}。可以先写作，最终 PDF 可能无法生成。`
      : "已找到 pdfLaTeX 和 BibTeX。" });
  return checks;
}
