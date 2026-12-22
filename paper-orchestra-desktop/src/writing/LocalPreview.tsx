import DOMPurify from "dompurify";
import { marked, Renderer } from "marked";
import renderMath from "katex/contrib/auto-render";
import "katex/dist/katex.min.css";
import { useLayoutEffect, useRef } from "react";

// Reading a draft must not fetch linked images, follow a link, run HTML
// or replace the editor's persisted text with rendered content.
const renderer = new Renderer();
const escapeText = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
renderer.html = ({ text }) => escapeText(text);
renderer.image = ({ text }) => `[图片 ${escapeText(text)}]`;
renderer.link = function ({ tokens }) { return this.parser.parseInline(tokens); };
renderer.heading = function ({ tokens, depth }) {
  const level = Math.min(6, depth + 2);
  return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>`;
};

export function LocalPreview({ text, label }: { text: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    try {
      const raw = marked.parse(text, { renderer, async: false, gfm: true });
      el.replaceChildren(DOMPurify.sanitize(raw, {
        ALLOWED_TAGS: ["p","b","strong","em","del","i","code","pre","blockquote","h3","h4","h5","h6",
          "table","thead","tbody","tr","th","td","ol","ul","li","hr","br"],
        ALLOWED_ATTR: ["start", "align"], RETURN_DOM_FRAGMENT: true,
      }));
      renderMath(el, {
        trust: false, throwOnError: false, maxExpand: 500, maxSize: 10,
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
        ],
      });
    } catch {
      el.textContent = text;
    }
  }, [text]);
  return <div role="region" tabIndex={0} aria-label={label + "预览"} className="material-preview" ref={ref} />;
}
