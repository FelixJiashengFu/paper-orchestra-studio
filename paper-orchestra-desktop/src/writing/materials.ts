import type { Materials, Project, ProjectSummary } from "../types";

export const FIELDS = {
  ideaMarkdown: {
    label: "研究思路",
    filename: "idea_sparse.md",
    prompt: "你想回答什么问题？\n\n写下研究对象、已有工作的局限，以及你准备用什么方法验证。可以直接粘贴 Markdown。",
    outline: [
      ["研究问题", "一句话说明研究对象和问题"],
      ["方法与对照", "如何检验假设，会和什么比较"],
      ["贡献与边界", "写下已有证据支持的贡献，标明仍需验证的部分"],
    ],
  },
  experimentalLogMarkdown: {
    label: "实验记录",
    filename: "experimental_log.md",
    prompt: "实际做了什么，观察到什么？\n\n记录条件、对照组、测量结果和单位。还没完成的实验可以标成计划。",
    outline: [
      ["材料与条件", "样品或数据来源、处理步骤、实验条件"],
      ["测量与结果", "列出原始数值、单位、重复次数和对照"],
      ["局限与待验证项", "误差来源、反例和下一步验证"],
    ],
  },
} as const;
export type MaterialField = keyof Materials;

export function outline(field: MaterialField) {
  return FIELDS[field].outline.map(([title, prompt]) => `## ${title}\n\n【待填：${prompt}】`).join("\n\n");
}

export function firstPrompt(text: string) {
  return /【待填：[^】\n]+】/.exec(text);
}

export function materialStatus(text: string) {
  if (!text.trim()) return "empty";
  if (firstPrompt(text)) return "prompt";
  const stripped = text.replace(/<!--[\s\S]*?-->/g, "").trim();
  return stripped && !stripped.split("\n").every((l) => !l.trim() || /^#{1,6}\s/.test(l.trim()))
    ? "ready" : "outline";
}

/** ATX headings outside fenced code, with UTF-16 offsets matching textarea selection. */
export function sections(text: string) {
  const list: { title: string; start: number }[] = [];
  let offset = 0;
  let fence = "";
  for (const line of text.split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker.startsWith(fence) && line.trim() === marker) fence = "";
    } else if (!fence) {
      const match = /^ {0,3}#{1,6}\s+(.+)$/.exec(line);
      if (match) list.push({ title: match[1].trim().slice(0, 80), start: offset });
    }
    offset += line.length + 1;
  }
  return list;
}

export function defaultProjectName(projects: Pick<ProjectSummary, "title">[]) {
  const titles = new Set(projects.map((p) => p.title.trim()));
  let i = 1;
  while (titles.has(`未命名论文 ${i}`)) i++;
  return `未命名论文 ${i}`;
}

export function exportName(title: string, date: Date) {
  const base = (title || "未命名论文").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").slice(0, 72);
  const stamp = date.toISOString().slice(0, 19).replaceAll(":", "-");
  return `${base}-写作材料-${stamp}.md`;
}

/** Compatible with tools/parse_intake_form.py. No paths, model settings or secrets. */
export function toIntake(project: Project) {
  const fields = [
    ["title", project.title],
    ["template", project.templateName],
    ["plotting", `${project.usePlotting ? "启用" : "关闭"} · ${project.plottingMaxCriticRounds} 轮`],
    ["idea", project.ideaMarkdown],
    ["log", project.experimentalLogMarkdown],
  ];
  const content = fields.map(([key, value]) => `<!-- PO:${key} -->\n${value}`).join("\n\n");
  const captions = project.figures.map((fig) => `- ${fig.fileName}  ${fig.caption}`);
  return `${content}\n\n<!-- PO:end -->\n` +
    (captions.length ? `\n## 附图和图注（仅供查阅）\n\n${captions.join("\n")}\n` : "");
}

export function prefer(key: string, fallback = "") {
  try { return window.localStorage.getItem("paper-orchestra." + key) ?? fallback; }
  catch { return fallback; }
}

export function remember(key: string, value: string) {
  try { window.localStorage.setItem("paper-orchestra." + key, value); }
  catch { /* Keep this session usable when persistent settings are blocked. */ }
}

export function issueHint(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
