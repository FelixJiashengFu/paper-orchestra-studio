import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, iframe, [contenteditable="true"], [tabindex]';

/**
 * Keyboard focus for a full-window overlay that is not a native <dialog>:
 * moves into it when it opens, stays in it while Tab is pressed, and returns
 * to the control that opened it.
 */
export function useModalFocus(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const root = ref.current;
    if (!active || !root) return;
    const opener = document.activeElement as HTMLElement | null;
    const stops = () =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length > 0
      );
    if (!root.contains(opener)) stops()[0]?.focus();

    function onKey(e: KeyboardEvent) {
      // An editor inside may use Tab itself.
      if (e.key !== "Tab" || e.defaultPrevented) return;
      const all = stops();
      if (all.length === 0) return;
      const at = document.activeElement;
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (at !== edge && root!.contains(at)) return;
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0]).focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref, active]);
}
