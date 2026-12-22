import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

interface Props {
  title: string;
  className?: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}

export function Dialog({ title, className = "", children, busy, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`writing-dialog ${className}`}
      aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    >
      <header className="writing-dialog-title">
        <h2 id={id}>{title}</h2>
        <button className="btn btn-ghost btn-icon" type="button" aria-label="关闭窗口" onClick={onClose} disabled={busy}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
