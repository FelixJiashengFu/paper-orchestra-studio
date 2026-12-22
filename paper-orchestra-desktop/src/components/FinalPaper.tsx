import { Expand, FileText, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, base64ToBytes } from "../api";
import { Dialog } from "../writing/Dialog";
import { PdfPreview } from "./PdfPreview";

// Share the virtualized, fit-to-width reader with the editor. The WebView's
// native PDF viewer remains available for text selection and search.
export function FinalPaper({ path }: { path: string }) {
  const [paper, setPaper] = useState<Uint8Array<ArrayBuffer>>();
  const [native, setNative] = useState(false);
  const [wide, setWide] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const page = useRef(1);
  const nativeFrame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let live = true;
    setError("");
    setPaper(undefined);
    api.readFileBase64(path).then((content) => {
      if (live) setPaper(base64ToBytes(content));
    }).catch((e) => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [path, attempt]);
  useEffect(() => {
    if (!paper || !native || !nativeFrame.current) return;
    const url = URL.createObjectURL(new Blob([paper], { type: "application/pdf" }));
    nativeFrame.current.src = `${url}#page=${page.current}&view=FitH`;
    return () => URL.revokeObjectURL(url);
  }, [native, paper, wide]);

  if (error) return <div className="empty-state" role="alert">
    <p>未能读取 PDF，请检查运行目录或用系统阅读器打开。</p>
    <details><summary>错误详情</summary>{error}</details>
    <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>重试</button>
  </div>;
  if (!paper) return <div className="empty-state" role="status"><Loader2 className="spin" size={18}/> 正在读取 PDF…</div>;

  const reader = (
    <div className="paper-reader">
      <div className="paper-controls">
        <button className="btn btn-ghost btn-sm" type="button" aria-pressed={native}
          onClick={() => setNative(!native)} title="切换到系统内嵌阅读器，用于选取文字和搜索">
          <FileText size={14} /> {native ? "返回适宽阅读" : "原生阅读器"}
        </button>
        {!wide && <button type="button" className="btn btn-sm" onClick={() => setWide(true)}>
          <Expand size={14} /> 专注阅读
        </button>}
      </div>
      {native ? <iframe className="av-pdf" ref={nativeFrame} title="生成的论文 PDF" /> :
        <PdfPreview data={paper} initialPage={page.current} onPageChange={(n) => { page.current = n; }}
          placeholder="正在排版预览…" />}
    </div>
  );
  return wide ? <Dialog title="最终论文" className="reader-dialog" onClose={() => setWide(false)}>{reader}</Dialog> : reader;
}
