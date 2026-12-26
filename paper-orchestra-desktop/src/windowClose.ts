import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, type RefObject } from "react";
import { confirmAction } from "./confirmAction.ts";
import { hasLibraryDrafts } from "./libraryDrafts.ts";

// Tauri destroys the window after an unprevented close. Two independent
// listeners could each close the window while the other's save is pending.
interface EditorGuard {
  hasUnsaved: () => boolean;
  closeWindowAfterSave: () => Promise<void>;
}
let editor: EditorGuard | undefined;

export function registerEditorGuard(guard: EditorGuard) {
  editor = guard;
  return () => { if (editor === guard) editor = undefined; };
}

interface CloseParts {
  dirty: () => boolean;
  save: () => Promise<unknown>;
  report: (message: string, error: boolean) => void;
  hasSettings: () => boolean;
  /** Quitting ends the runs this app started. */
  hasRun: () => boolean;
  disposed: () => boolean;
  destroy: () => Promise<void>;
}

/** Runs on a close request; the close is stopped before anything is awaited. */
export function closeHandler({ dirty, save, report, hasSettings, hasRun, disposed, destroy }: CloseParts) {
  let closing = false;
  return async (event: { preventDefault: () => void }) => {
    const clean = !dirty() && !hasSettings() && !hasRun() && !hasLibraryDrafts() && !editor?.hasUnsaved();
    if (disposed() || (clean && !closing)) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    try {
      if (dirty()) await save();
      if (disposed() || dirty()) return;
      if (hasSettings() && !(await confirmAction("退出会放弃未保存的设置。确定退出吗？"))) return;
      if (hasLibraryDrafts() && !(await confirmAction("退出会放弃文献库里未保存的笔记。确定退出吗？"))) return;
      if (hasRun() && !(await confirmAction(
        "还有论文正在生成。退出会停止从本应用启动的生成，已写入的文件会保留，下次可以在「运行与日志」里从断点继续。确定退出吗？"
      ))) return;
      // The page stays live behind a question: an edit made meanwhile is saved too.
      if (dirty()) await save();
      if (disposed() || dirty()) return;
      if (editor?.hasUnsaved()) await editor.closeWindowAfterSave();
      else await destroy();
    } catch (error) {
      report("已保留窗口，请检查未保存的内容。" + String(error), true);
    } finally {
      closing = false;
    }
  };
}

export function useWindowClose(
  dirty: () => boolean, save: () => Promise<unknown>, report: (message: string, error: boolean) => void,
  pendingSettings: boolean, hasRun: RefObject<() => boolean>,
) {
  const hasSettings = useRef(pendingSettings);
  hasSettings.current = pendingSettings;
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!dirty() && !hasSettings.current && !hasLibraryDrafts()) return;
      if (dirty()) void save().catch(() => undefined);
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    try {
      const app = getCurrentWindow();
      app.onCloseRequested(closeHandler({
        dirty, save, report,
        hasSettings: () => hasSettings.current,
        hasRun: () => hasRun.current(),
        disposed: () => disposed,
        destroy: () => app.destroy(),
      })).then((off) => { if (disposed) off(); else unlisten = off; }, () => undefined);
    } catch {
      // Browser previews only need the beforeunload guard.
    }
    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [dirty, save, report, hasRun]);
}
