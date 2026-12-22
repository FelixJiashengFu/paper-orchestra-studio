import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef } from "react";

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

export function useWindowClose(
  dirty: () => boolean, save: () => Promise<unknown>, report: (message: string, error: boolean) => void,
  pendingSettings: boolean,
) {
  const hasSettings = useRef(pendingSettings);
  hasSettings.current = pendingSettings;
  useEffect(() => {
    let disposed = false;
    let closing = false;
    let unlisten: (() => void) | undefined;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!dirty() && !hasSettings.current) return;
      if (dirty()) void save().catch(() => undefined);
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    try {
      const app = getCurrentWindow();
      app.onCloseRequested(async (event) => {
        if (disposed || (!dirty() && !hasSettings.current && !editor?.hasUnsaved() && !closing)) return;
        event.preventDefault();
        if (closing) return;
        closing = true;
        try {
          if (dirty()) await save();
          if (disposed || dirty()) return;
          if (hasSettings.current && !window.confirm("退出会放弃未保存的设置。确定退出吗？")) return;
          if (editor?.hasUnsaved()) await editor.closeWindowAfterSave();
          else await app.destroy();
        } catch (error) {
          report("已保留窗口，请检查未保存的内容。" + String(error), true);
        } finally {
          closing = false;
        }
      }).then((off) => { if (disposed) off(); else unlisten = off; }, () => undefined);
    } catch {
      // Browser previews only need the beforeunload guard.
    }
    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [dirty, save, report]);
}
