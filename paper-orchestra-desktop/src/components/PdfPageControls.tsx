import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { parsePageNumber } from "../pdfNavigation";

interface Props {
  page: number;
  pages: number;
  go: (page: number) => void;
}

export function PdfPageControls({ page, pages, go }: Props) {
  const [entry, setEntry] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const hint = useId();
  function reset() {
    setEntry(null);
    setInvalid(false);
  }

  return (
    <div className="paper-page-controls" role="group" aria-label="翻页">
      <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label="上一页"
        disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={15} /></button>
      <span className="le-pdf-pages">
        <input type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
          aria-label="跳转到页码" title="输入页码，按回车跳转" aria-describedby={hint} aria-invalid={invalid}
          value={entry ?? page} size={Math.max(2, String(pages).length)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { setEntry(e.target.value); setInvalid(false); }}
          onBlur={reset}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.blur();
            } else if (e.key === "Enter") {
              e.preventDefault();
              const target = parsePageNumber(e.currentTarget.value, pages);
              if (target === null) {
                setInvalid(true);
                e.currentTarget.select();
              } else {
                go(target);
                e.currentTarget.blur();
              }
            }
          }} />
        <span aria-hidden="true"> / {pages}</span>
        <span className="rv-sr" aria-live="polite">第 {page} 页，共 {pages} 页</span>
        <span id={hint} className={invalid ? "le-page-error" : "rv-sr"} role={invalid ? "alert" : undefined}>
          {invalid ? `请输入 1 至 ${pages} 的整数页码` : `共 ${pages} 页。按回车跳转，按 Escape 取消。`}
        </span>
      </span>
      <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label="下一页"
        disabled={page >= pages} onClick={() => go(page + 1)}><ChevronRight size={15} /></button>
    </div>
  );
}
