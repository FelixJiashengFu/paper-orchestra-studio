/// <reference types="vite/client" />

import artifactsIcon from "@material-design-icons/svg/outlined/description.svg?url";
import workspaceIcon from "@material-design-icons/svg/outlined/edit_note.svg?url";
import libraryIcon from "@material-design-icons/svg/outlined/library_books.svg?url";
import sidebarIcon from "@material-design-icons/svg/outlined/menu_open.svg?url";
import runsIcon from "@material-design-icons/svg/outlined/receipt_long.svg?url";
import studioIcon from "@material-design-icons/svg/outlined/science.svg?url";
import searchIcon from "@material-design-icons/svg/outlined/search.svg?url";
import settingsIcon from "@material-design-icons/svg/outlined/tune.svg?url";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { NavTab } from "../types";

export const STUDIO_VIEWS = {
  workspace: { label: "工作台", icon: workspaceIcon, search: "workspace" },
  studio: { label: "科研工坊", icon: studioIcon, search: "research studio" },
  library: { label: "文献与图谱", icon: libraryIcon, search: "library" },
  runs: { label: "运行与日志", icon: runsIcon, search: "runs logs" },
  artifacts: { label: "成果与 PDF", icon: artifactsIcon, search: "artifacts pdf" },
  settings: { label: "环境与算力", icon: settingsIcon, search: "settings environment" },
} satisfies Record<NavTab, { label: string; icon: string; search: string }>;

export const VIEW_IDS = Object.keys(STUDIO_VIEWS) as NavTab[];
export const SIDEBAR_ICON = sidebarIcon;
export const SEARCH_ICON = searchIcon;

export function StudioIcon({ source }: { source: string }) {
  const mask = `url("${source}")`;
  return (
    <span
      className="studio-icon"
      aria-hidden="true"
      style={{ WebkitMaskImage: mask, maskImage: mask }}
    />
  );
}

export interface StudioCommand {
  id: string;
  label: string;
  detail?: string;
  search?: string;
  icon?: string;
  run: () => void;
}

interface CommandDialogProps {
  open: boolean;
  onClose: () => void;
  commands: StudioCommand[];
}

export function StudioCommandDialog({ open, onClose, commands }: CommandDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const matches = commands.filter((command) =>
    [command.label, command.detail, command.search].some((text) =>
      text?.toLocaleLowerCase().includes(normalized)
    )
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog?.open) {
      dialog.close();
    }
  }, [open]);

  function choose(command: StudioCommand) {
    dialogRef.current?.close();
    command.run();
  }

  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === "Enter" && event.target === inputRef.current && matches[0]) {
      event.preventDefault();
      choose(matches[0]);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>(
      ".studio-command-result"
    ) ?? []);
    if (buttons.length === 0) return;
    event.preventDefault();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? current + 1 : (current < 0 ? -1 : current - 1);
    buttons[(next + buttons.length) % buttons.length]?.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      className="studio-command-dialog"
      aria-labelledby="studio-command-title"
      onKeyDown={handleKey}
      onClose={() => {
        setQuery("");
        onClose();
      }}
    >
      <div className="studio-command-head">
        <h2 id="studio-command-title">快速跳转</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialogRef.current?.close()}>
          关闭
        </button>
      </div>
      <label className="studio-command-search">
        <StudioIcon source={SEARCH_ICON} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="搜索面板或项目"
          placeholder="搜索面板、项目或操作"
        />
      </label>
      <div className="studio-command-results">
        {matches.map((command) => (
          <button
            key={command.id}
            type="button"
            className="studio-command-result"
            onClick={() => choose(command)}
          >
            {command.icon && <StudioIcon source={command.icon} />}
            <span>{command.label}</span>
            {command.detail && <small>{command.detail}</small>}
          </button>
        ))}
        {matches.length === 0 && <p className="studio-no-results" role="status">没有匹配的结果</p>}
      </div>
    </dialog>
  );
}
