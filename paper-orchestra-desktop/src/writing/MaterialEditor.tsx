import { ArrowRight, BookOpen, Eye, ListTree, PencilLine, TextCursorInput } from "lucide-react";
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FIELDS, firstPrompt, outline, sections, type MaterialField } from "./materials";
import type { Destination } from "./review";

const LocalPreview = lazy(() => import("./LocalPreview").then(m => ({ default: m.LocalPreview })));

export interface Jump { target: Destination; selection?: [number, number]; }

interface Props {
  field: MaterialField;
  value: string;
  jump?: Jump;
  onChange: (value: string, preserve?: boolean) => void;
}

function focusText(el: HTMLTextAreaElement, from: number, end = from) {
  el.focus({ preventScroll: true });
  el.setSelectionRange(from, end);
  // Match wrapping, including long lines and CJK, using the textarea's own metrics.
  const mirror = el.cloneNode(false) as HTMLTextAreaElement;
  mirror.removeAttribute("id");
  mirror.setAttribute("aria-hidden", "true");
  mirror.tabIndex = -1;
  Object.assign(mirror.style, {
    position: "absolute", visibility: "hidden", height: "0", minHeight: "0",
    width: el.clientWidth + "px", overflow: "hidden", resize: "none",
  });
  el.parentElement!.appendChild(mirror);
  mirror.value = el.value.slice(0, from) + " ";
  el.scrollTop = Math.max(0, mirror.scrollHeight - el.clientHeight * 0.52);
  mirror.remove();
  el.scrollIntoView({ block: "nearest" });
}

export function MaterialEditor({ field, value, jump, onChange }: Props) {
  const meta = FIELDS[field];
  const [previewing, setPreviewing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const prompt = firstPrompt(value);
  const headings = useMemo(() => sections(value), [value]);
  const selection = useRef<[number, number] | null>(null);
  const handled = useRef<Jump | null>(null);
  const preview = previewing && Boolean(value);

  function openAt(start: number, end = start) {
    if (input.current && !preview) focusText(input.current, start, end);
    else {
      selection.current = [start, end];
      setPreviewing(false);
    }
  }

  useLayoutEffect(() => {
    if (jump?.target !== field || handled.current === jump) return;
    handled.current = jump;
    const slot = firstPrompt(value);
    selection.current = jump.selection ?? (slot ? [slot.index, slot.index + slot[0].length] : [value.length, value.length]);
    setPreviewing(false);
  }, [jump, field, value]);

  useLayoutEffect(() => {
    if (!preview && selection.current && input.current && !input.current.closest("[hidden]")) {
      focusText(input.current, ...selection.current);
      selection.current = null;
    }
  });

  function addOutline() {
    const text = outline(field);
    const slot = firstPrompt(text)!;
    selection.current = [slot.index, slot.index + slot[0].length];
    onChange(text, true);
  }

  return (
    <article className="material-page" aria-label={meta.label + "编辑区"}>
      <div className="material-heading">
        <h2>{meta.label}</h2>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!value}
          aria-label={`${preview ? "编辑" : "预览"}${meta.label}`}
          title={preview ? "返回编辑" : "本机预览 Markdown、表格和数学公式"}
          onClick={() => {
            if (preview) openAt(input.current?.selectionStart ?? value.length, input.current?.selectionEnd);
            else setPreviewing(true);
          }}>
          {preview ? <PencilLine size={15} /> : <Eye size={15} />} {preview ? "编辑" : "预览"}
        </button>
      </div>
      <div className="material-body">
        <textarea
          id={`writing-${field}`} className="material-input" ref={input} hidden={preview}
          aria-label={meta.label} placeholder={meta.prompt} value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {preview && <Suspense fallback={<div className="material-preview" role="status">正在打开预览…</div>}>
          <LocalPreview text={value} label={meta.label} />
        </Suspense>}
      </div>
      <footer className="material-footer">
        {!value.trim() ? (
          <button className="btn btn-ghost btn-sm" type="button" onClick={addOutline} aria-label={`插入${meta.label}提纲`}>
            <ListTree size={15} /> 插入提纲
          </button>
        ) : prompt ? (
          <button className="btn btn-ghost btn-sm material-next" type="button" onClick={() => {
            const after = input.current?.selectionEnd ?? 0;
            const next = firstPrompt(value.slice(after));
            const start = next ? next.index + after : prompt.index;
            openAt(start, start + (next ?? prompt)[0].length);
          }}>
            <TextCursorInput size={14} /> 定位待填项 <ArrowRight size={13} />
          </button>
        ) : headings.length > 0 ? (
          <label className="material-outline">
            <BookOpen size={14} />
            <select aria-label={`跳转到${meta.label}的小节`} value=""
              onChange={(e) => openAt(Number(e.target.value))}>
              <option value="" disabled>跳转小节</option>
              {headings.map(({ title, start }) => <option value={start} key={start}>{title}</option>)}
            </select>
          </label>
        ) : <span className="material-file">{meta.filename}</span>}
        <span title={meta.filename}>{value.length.toLocaleString()} 字符</span>
      </footer>
    </article>
  );
}
