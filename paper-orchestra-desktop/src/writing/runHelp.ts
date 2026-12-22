import type { RunLogEntry, RunRecord } from "../types";
import type { Destination } from "./review";

export interface RunAdvice {
  title: string;
  message: string;
  destination?: Destination | "artifacts" | "workspace";
  action?: string;
  line?: number;
}

// Prefer the last specific failure over a generic exit code. Never copy raw
// log content (which can contain file paths and credentials) into guidance.
const cases: [RegExp, RunAdvice][] = [
  [/no llm api credentials|has no api key|invalid[_ ]api[_ ]key|authenticationerror|unauthorized|\b401\b|未配置.*密钥|密钥.*无效/i,
    { title: "检查模型登录或密钥", message: "确认使用的模型平台和密钥是否匹配。使用订阅时，请先在对应 CLI 中登录。",
      destination: "models", action: "检查模型设置" }],
  [/CLI is not installed|not logged in|please (sign|log) in|login required|需要登录|未登录/i,
    { title: "订阅工具需要检查", message: "确认指定的 CLI 已安装并且已登录。切换服务时请留意费用。",
      destination: "models", action: "检查订阅" }],
  [/insufficient_quota|quota exceeded|billing limit|余额不足|额度不足/i,
    { title: "模型额度可能不足", message: "请先核对额度和计费方式。继续前可以在设置中改用其他可用模型。",
      destination: "models", action: "查看模型" }],
  [/too many requests|rate.?limit(?:ed|error| exceeded|\s*[:(])|\b429\b|请求过于频繁/i,
    { title: "请求过于频繁", message: "先等服务恢复，再从断点继续。连续重试可能延长等待时间。" }],
  [/ModuleNotFoundError|No module named|importerror|failed to spawn|python.*not found|paper_writing_cli\.py not found/i,
    { title: "检查 Python 和后端依赖", message: "选择安装过项目依赖的 Python 解释器，再核对后端所在的文件夹。",
      destination: "local", action: "检查本地环境" }],
  [/could not acquire the pipeline lock|already running|正在运行中/i,
    { title: "同一个目录可能正在生成", message: "先确认之前的进程是否仍在写入，等它结束后再继续。" }],
  [/latex template (?:directory not found|file is missing)|template\.tex.*not found|模板目录不存在/i,
    { title: "模板文件不完整", message: "恢复原模板后可以继续上次运行。如果要更换模板，请从工作台重新生成。",
      destination: "template", action: "查看模板" }],
  [/No space left on device|disk (?:is )?full|not enough space|磁盘空间不足|permission denied|access is denied|拒绝访问/i,
    { title: "检查输出目录", message: "确认磁盘空间和写入权限，并关闭占用文件的程序。",
      destination: "local", action: "查看输出设置" }],
  [/attached figure file|failed to copy figure|cannot find.*\.(?:jpg|png|jpeg)|图表文件同名|找不到图表文件/i,
    { title: "核对附图", message: "原图可能已经移动或重名。修正附件后请用当前材料重新生成。",
      destination: "figures", action: "查看附件" }],
  [/pdflatex.*(?:missing|not found|not recognized)|bibtex.*(?:missing|not found)|latexmk.*not found|缺少.*(?:latex|bibtex)/i,
    { title: "未找到编译工具", message: "请确认已安装 TeX 和 BibTeX，安装后重新打开工作台。",
      destination: "local", action: "查看编译环境" }],
  [/! (?:LaTeX|Package|Undefined control)|latex.*(?:error|fail)|compilation failed|without producing final_paper\.pdf|编译失败/i,
    { title: "PDF 没有生成", message: "先查看已写出的源码和编译日志。若有可编辑的 LaTeX，修正后可直接编译。",
      destination: "artifacts", action: "查看已有成果" }],
  [/connect(?:ion)?error|timed out|timeouterror|name resolution|connection reset|连接超时|网络不可用/i,
    { title: "网络或服务暂时不可用", message: "确认网络和服务地址后再继续。已写入的阶段结果仍保留在运行目录中。" }],
];

export function runAdvice(run: RunRecord, logs: RunLogEntry[]): RunAdvice | undefined {
  if (run.status === "cancelled") return {
    title: "本次生成已停止",
    message: "继续运行会使用上次的材料快照。若已修改思路或记录，请从工作台重新生成。",
    destination: "workspace", action: "回到工作台",
  };
  if (run.status !== "failed") return;
  for (let index = logs.length - 1; index >= Math.max(0, logs.length - 200); index--) {
    const entry = logs[index];
    if (entry.runId !== run.id) continue;
    const match = cases.find(([re]) => re.test(entry.line.slice(-4000)));
    if (match) return { ...match[1], line: index + 1 };
  }
  return cases.find(([re]) => re.test(run.errorMessage ?? ""))?.[1] ?? {
    title: "本次生成未完成",
    message: "查看日志末尾的错误信息。可以保留已有成果，处理问题后再从断点继续。",
    destination: "artifacts", action: "查看已有成果",
  };
}
