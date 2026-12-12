import { Check, FileUp, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../api";
import type { LibraryItem } from "../types";
import type { ExchangeRequest, ExportFormat, Preview } from "../referenceExchange";
import "./reference-exchange.css";

interface Props {
  items: LibraryItem[];
  filtered: LibraryItem[];
  folder: string;
  projectId: string | null;
  busy: boolean;
  setWorking: (working: boolean) => void;
  onImported: (firstId: string, folder: string) => Promise<void>;
  onExported: (format: ExportFormat, text: string) => void;
  onExportLegacy: (format: "bibtex" | "gb7714") => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
}

function convert(data: ExchangeRequest & { action: "parse" }): Promise<Preview>;
function convert(data: ExchangeRequest & { action: "export" }): Promise<string>;
function convert(data: ExchangeRequest): Promise<Preview | string> {
  // https://vite.dev/guide/features.html#web-workers
  const worker = new Worker(new URL("../referenceExchange.worker.ts", import.meta.url), { type: "module" });
  let timer: number;
  return new Promise<Preview | string>((resolve, reject) => {
    timer = window.setTimeout(() => reject(new Error("转换超时，请检查格式或减小文件。")), 30000);
    worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
    worker.onerror = () => reject(new Error("无法加载本地文献转换器。"));
    worker.postMessage(data);
  }).finally(() => {
    window.clearTimeout(timer);
    worker.terminate();
  });
}

export function ReferenceExchange({ items, filtered, folder, projectId, busy, setWorking, onImported, onExported, onExportLegacy, onToast }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<(Preview & { filename: string; project: string | null }) | null>(null);
  const [destination, setDestination] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);

  async function load(file: File) {
    setWorking(true);
    setPending(true);
    try {
      const existing = items.map(({ title, year, doi, bibtex }) => ({ title, year, doi, bibtex }));
      const result = await convert({ action: "parse", file, existing });
      setPreview({ ...result, filename: file.name, project: projectId });
      setChosen(new Set(result.rows.filter(row => !row.duplicate).map(row => row.key)));
      setDestination(folder === "all" || folder === "__project__" ? "默认文献夹" : folder);
    } catch (error) {
      onToast(`无法读取题录，请确认文件格式和 UTF-8 编码。 ${error}`, true);
    } finally {
      setWorking(false);
      setPending(false);
    }
  }

  async function save() {
    if (!preview || !chosen.size || busy) return;
    const target = destination.trim();
    if (!target || target === "all" || target === "__project__") {
      onToast("请填写有效的文献夹名称。", true);
      return;
    }
    setWorking(true);
    try {
      const selection = preview.rows.filter(row => chosen.has(row.key))
        .map(({ item }) => ({ ...item, folder: target, projectId: preview.project }));
      const ids = await api.importLibraryItems(selection);
      setPreview(null);
      await onImported(ids[0], target);
      onToast(`已将 ${ids.length} 条文献导入「${target}」`);
    } catch (error) {
      onToast(`批量导入失败：${error}`, true);
    } finally {
      setWorking(false);
    }
  }

  async function exportSelection(format: ExportFormat) {
    setWorking(true);
    try {
      const records = filtered.map(({ title, year, authors, venue, url, doi, bibtex, abstractText }) =>
        ({ title, year, authors, venue, url, doi, bibtex, abstractText }));
      onExported(format, await convert({ action: "export", items: records, format }));
    } catch (error) {
      onToast(`导出失败：${error}`, true);
    } finally {
      setWorking(false);
    }
  }

  const duplicates = preview?.rows.filter(row => row.duplicate) ?? [];
  const chosenRepeats = duplicates.filter(row => chosen.has(row.key)).length;
  return (
    <section className="ref-exchange" aria-label="本地文献交换">
      <div className="ref-actions">
        <input ref={input} type="file" accept=".bib,.bibtex,.ris,.json" hidden onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }} />
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => input.current?.click()}>
          {pending ? <Loader2 className="spin" size={14} /> : <FileUp size={14} />} {preview ? "重新选择" : "批量导入"}
        </button>
        <span className="hint">BibTeX · RIS · CSL-JSON，离线转换</span>
        <span className="hint ref-push">当前筛选 {filtered.length} 条</span>
        <button type="button" className="btn btn-sm" disabled={busy || !filtered.length} onClick={() => void onExportLegacy("gb7714")}>
          导出 GB/T 7714
        </button>
        <button type="button" className="btn btn-sm" disabled={busy || !filtered.length} onClick={() => void onExportLegacy("bibtex")}>
          导出 .bib
        </button>
        <button type="button" className="btn btn-sm" disabled={busy || !filtered.length} onClick={() => void exportSelection("ris")}>
          导出 RIS
        </button>
        <button type="button" className="btn btn-sm" disabled={busy || !filtered.length} onClick={() => void exportSelection("csl-json")}>
          导出 CSL-JSON
        </button>
      </div>
      {preview && (
        <div className="ref-preview">
          <div className="ref-actions">
            <strong>{preview.filename}</strong>
            <span className="hint" role="status">{preview.rows.length} 条可导入 · {duplicates.length} 条疑似重复</span>
            <button type="button" className="btn btn-sm btn-ghost ref-push" disabled={busy}
              onClick={() => setChosen(new Set(preview.rows.filter(row => !row.duplicate).map(row => row.key)))}>
              仅选新文献
            </button>
            <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setChosen(new Set())}>清空选择</button>
          </div>
          {!!preview.skipped.length && <div className="ref-warning" role="status">
            第 {preview.skipped.slice(0, 10).join("、")}{preview.skipped.length > 10 ? " …" : ""} 条缺少标题，已跳过 {preview.skipped.length} 条
          </div>}
          <div className="ref-list">
            {preview.rows.map(({ item, key, duplicate }) => (
              <label className="ref-record" key={key}>
                <input type="checkbox" checked={chosen.has(key)} disabled={busy} onChange={e => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(key); else next.delete(key);
                  setChosen(next);
                }} />
                <span>
                  <strong>{item.title}</strong>
                  <span className="hint">{[item.authors, item.year, item.venue, item.doi].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="ref-key">
                  {duplicate && <span className="badge badge-warn">{duplicate}</span>}
                  <code>{key}</code>
                </span>
              </label>
            ))}
          </div>
          <div className="ref-actions">
            <label htmlFor="ref-destination">文献夹</label>
            <input id="ref-destination" className="input" list="ref-folders" value={destination} disabled={busy}
              onChange={e => setDestination(e.target.value)} />
            <datalist id="ref-folders">{[...new Set(items.map(i => i.folder))].map(f => <option key={f} value={f} />)}</datalist>
            <span className="hint">{preview.project ? "关联所选课题" : "不关联课题"} · 仅新增</span>
            {chosenRepeats > 0 && <span className="ref-warning">含 {chosenRepeats} 条疑似重复</span>}
            <button type="button" className="btn btn-sm btn-ghost ref-push" disabled={busy} onClick={() => setPreview(null)}>取消</button>
            <button type="button" className="btn btn-sm btn-primary" disabled={busy || !chosen.size || !destination.trim()} onClick={() => void save()}>
              <Check size={14} /> 导入所选 {chosen.size} 条
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
