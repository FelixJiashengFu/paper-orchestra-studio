import type { Materials } from "../types";
import type { MaterialField } from "./materials";

interface Rule {
  label: string;
  pattern: RegExp;
  help: string;
}

const rules: Rule[] = [
  {
    label: "背景套话",
    pattern: /随着[^，。\n]{1,22}的(?:快速|迅速|飞速|蓬勃)发展|众所周知|在当今[^，。\n]{0,14}时代|\b(?:in today's (?:rapidly )?evolving|in the ever[- ]evolving landscape of|as is well known)\b/gi,
    help: "试着从一个具体问题开头。现有方法在哪种条件下会失效？这项工作要解决什么？",
  },
  {
    label: "冗长引导",
    pattern: /(?:值得|需要|有必要)(?:特别)?(?:注意|指出|强调)的是|毋庸置疑的是|不难看出|\b(?:it is (?:important|worth|interesting) to (?:note|mention|emphasize) that|it is worth noting that|in order to)\b/gi,
    help: "试着删掉引导语，直接写后面的观察。如果重点是例外或局限，可以先说具体条件。",
  },
  {
    label: "证据范围",
    pattern: /毫无疑问|完全证明|彻底解决|绝对保证|无可辩驳|直接导致|\b(?:clearly proves?|conclusively demonstrates?|beyond (?:any|all) doubt|always guarantees?|directly causes?)\b/gi,
    help: "请核对证据能支持的范围。如果只观察到关联，可以先交代研究条件和可能的其他解释。",
  },
  {
    label: "量化比较",
    pattern: /显著(?:提高|降低|改善|优于|增加|减少)|具有统计学意义|大幅(?:提高|降低|改善)|大量(?:数据|样本|实验)|高出数倍|\b(?:statistically significant|significantly (?:better|improved|higher|lower|increased|decreased)|a large number of)\b/gi,
    help: "具体和谁比、差多少？优先给出真实数值、单位和不确定性。涉及统计显著性时，请核对检验方法。",
  },
  {
    label: "首创性",
    pattern: /首次(?:报道|提出|发现|实现|证明)|填补了?[^。！？，\n]{0,12}空白|\b(?:for the first time|never before reported|the first (?:study|work|report|method) to)\b/gi,
    help: "请核对检索范围和相近工作。也可以直接写清本研究在方法、数据或条件上的差异。",
  },
  {
    label: "待补内容",
    pattern: /【待填：[^】\n]+】|待核实|待补(?:充|引文|引用)?|\b(?:TODO|FIXME|TBD|citation needed|insert citation|ref needed)\b/gi,
    help: "确认是否已经找到数据或出处。仍缺材料时保留待办，避免把计划写成已完成的结果。",
  },
  {
    label: "重复用词",
    pattern: /\b([a-z]{2,})[ \t]+\1\b/gi,
    help: "检查相邻的两个英文词是否有意重复，例如 “had had” 可能符合原意。",
  },
];

export interface Cue {
  field: MaterialField;
  start: number;
  end: number;
  line: number;
  label: string;
  help: string;
  before: string;
  phrase: string;
  after: string;
}

function mask(span: string) {
  return span.replace(/[^\n]/g, " ");
}

export function reviewProse(materials: Materials, limit = 80) {
  const cues: Cue[] = [];
  for (const field of ["ideaMarkdown", "experimentalLogMarkdown"] as const) {
    const text = materials[field];
    let fence = "", offset = 0, line = 0;
    // Preserve UTF-16 offsets, including emoji, for setSelectionRange.
    const masked = text.replace(/<!--[\s\S]*?(?:-->|$)|\$\$[\s\S]*?(?:\$\$|$)|\\\[[\s\S]*?(?:\\\]|$)/g, mask);
    for (const raw of masked.split("\n")) {
      line++;
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
      if (marker || fence) {
        if (!fence && marker) fence = marker;
        else if (marker?.startsWith(fence) && raw.trim() === marker) fence = "";
      } else {
        const prose = raw.replace(/`+[^`\n]+`+|\$[^$\n]+\$|\\\([^\n]*?\\\)|https?:\/\/\S+|\\(?:cite\w*|ref|label|url)\{[^{}]*\}/g, mask);
        const matches: Cue[] = [];
        for (const { label, pattern, help } of rules) {
          for (const match of prose.matchAll(pattern)) {
            const start = offset + match.index!;
            const end = start + match[0].length;
            matches.push({ field, start, end, line, label, help,
              before: text.slice(Math.max(offset, start - 32), start),
              phrase: text.slice(start, end), after: text.slice(end, Math.min(offset + raw.length, end + 42)) });
            if (matches.length >= limit + 1) break;
          }
        }
        matches.sort((a, b) => a.start - b.start);
        cues.push(...matches);
        if (cues.length > limit) return { cues: cues.slice(0, limit), more: true };
      }
      offset += raw.length + 1;
    }
  }
  return { cues, more: false };
}
