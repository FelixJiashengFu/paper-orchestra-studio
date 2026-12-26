/**
 * TeX in a Markdown report: taken out before Markdown and the sanitizer run,
 * typeset by KaTeX, and put back only where the reader sees text. A report is
 * written by a model from files the user did not write, so nothing in it may
 * reach the page as markup that the sanitizer has not seen.
 */
import katex from "katex";

export interface MathSpan {
  tex: string;
  html: string;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function typeset(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), { displayMode, throwOnError: false, strict: false });
  } catch {
    // Not a TeX error (those are shown in red), e.g. braces nested too deep for the parser.
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

export function maskMath(md: string): { masked: string; math: Map<string, MathSpan> } {
  const math = new Map<string, MathSpan>();

  // Fenced code blocks and inline code first, so `$` inside code is untouched.
  const code: string[] = [];
  const maskCode = (text: string) => `@@PO_CODE_${code.push(text) - 1}@@`;
  let out = md.replace(/```[\s\S]*?```/g, maskCode).replace(/`[^`\n]+`/g, maskCode);

  const maskTex = (tex: string, displayMode: boolean): string => {
    const key = `PO_MATH_${math.size}_TOKEN`;
    math.set(key, { tex, html: typeset(tex, displayMode) });
    return displayMode ? `\n\n<div>${key}</div>\n\n` : key;
  };

  // Display math: $$...$$ and \[...\]
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => maskTex(tex, true));
  out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_m, tex: string) => maskTex(tex, true));

  // Inline math: \(...\) and $...$ (avoiding literal currency like $100). No
  // lookbehind: the WebView of macOS before 13.3 rejects the whole expression.
  out = out.replace(/\\\((.+?)\\\)/g, (_m, tex: string) => maskTex(tex, false));
  out = out.replace(/(^|[^\\$])\$(?!\s)([^$\n]*[^$\s])\$(?!\d)/g, (full, prefix: string, tex: string) =>
    /^\d+(?:\.\d+)?$/.test(tex.trim()) ? full : prefix + maskTex(tex, false)
  );

  return { masked: out.replace(/@@PO_CODE_(\d+)@@/g, (_m, i) => code[Number(i)] ?? ""), math };
}

/**
 * Puts the formulas back into sanitized, serialized HTML. Inside a tag (a link
 * title, say) the token becomes its escaped TeX source: KaTeX's own quotes
 * would end the attribute there and turn the rest of its text into markup.
 */
export function insertMath(html: string, math: Map<string, MathSpan>): string {
  return html.replace(/<(?:[^">]|"[^"]*")*>|PO_MATH_\d+_TOKEN/g, (part) =>
    part.startsWith("<")
      ? part.replace(/PO_MATH_\d+_TOKEN/g, (key) => escapeHtml(math.get(key)?.tex ?? key))
      : (math.get(part)?.html ?? part)
  );
}
