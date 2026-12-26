import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { api } from "./api";
import type { Project } from "./types";
import { useWindowClose } from "./windowClose";

type SaveState = "saved" | "dirty" | "saving";

function editableFields(project: Project) {
  return {
    title: project.title,
    templateName: project.templateName,
    writerModel: project.writerModel,
    reflectionModel: project.reflectionModel,
    plottingModel: project.plottingModel,
    imageModel: project.imageModel,
    researchCutoff: project.researchCutoff,
    usePlotting: project.usePlotting,
    plottingMaxCriticRounds: project.plottingMaxCriticRounds,
    ideaMarkdown: project.ideaMarkdown,
    experimentalLogMarkdown: project.experimentalLogMarkdown,
  };
}

export function useProjectDraft(
  onError: (message: string, isError?: boolean) => void, pendingSettings: boolean, hasRun: RefObject<() => boolean>,
) {
  const [project, setProject] = useState<Project | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const preservePrevious = useRef(false);
  const latestProject = useRef<Project | null>(null);
  const status = useRef<SaveState>("saved");
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef(Promise.resolve());

  const clearTimer = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  const setStatus = useCallback((next: SaveState) => {
    status.current = next;
    setSaveState(next);
  }, []);

  const replaceProject = useCallback((next: Project | null) => {
    clearTimer();
    setSaveError("");
    preservePrevious.current = false;
    latestProject.current = next;
    setProject(next);
    setStatus("saved");
  }, [clearTimer, setStatus]);

  // SQLite checks the revision on every project write. Serialize saves and
  // attachment mutations that advance the same revision.
  const enqueue = useCallback(<T,>(action: () => Promise<T>): Promise<T> => {
    const result = queue.current.then(action);
    queue.current = result.then(() => undefined, () => undefined);
    return result;
  }, []);

  const applySavedProject = useCallback((before: Project, saved: Project) => {
    const current = latestProject.current;
    if (current?.id !== saved.id) return;
    setSaveError("");
    if (current === before) {
      replaceProject(saved);
      return;
    }

    // Retain edits typed during the write while accepting normalization, the
    // fresh revision and current attachment metadata from SQLite.
    const oldFields = editableFields(before);
    const currentFields = editableFields(current);
    const newerEdits = Object.fromEntries(
      (Object.keys(currentFields) as (keyof typeof currentFields)[])
        .filter((key) => currentFields[key] !== oldFields[key])
        .map((key) => [key, currentFields[key]])
    );
    const captions = new Map(current.figures.map((f) => [f.id, f.caption]));
    const oldCaptions = new Map(before.figures.map((f) => [f.id, f.caption]));
    let captionsChanged = false;
    const figures = saved.figures.map((fig) => {
      const caption = captions.get(fig.id);
      if (caption === undefined || caption === oldCaptions.get(fig.id)) return fig;
      captionsChanged = true;
      return { ...fig, caption };
    });
    const next = { ...saved, ...newerEdits, figures };
    latestProject.current = next;
    setProject(next);
    setStatus(Object.keys(newerEdits).length > 0 || captionsChanged ? "dirty" : "saved");
  }, [replaceProject, setStatus]);

  // Call from inside the queue for actions that must follow the last edit.
  const flush = useCallback(async () => {
    clearTimer();
    let current = latestProject.current;
    while (current && status.current !== "saved") {
      setStatus("saving");
      const preserve = preservePrevious.current;
      preservePrevious.current = false;
      try {
        const saved = await api.saveProject({
          id: current.id,
          expectedUpdatedAt: current.updatedAt,
          figureCaptions: Object.fromEntries(current.figures.map((f) => [f.id, f.caption])),
          preservePrevious: preserve,
          ...editableFields(current),
        });
        applySavedProject(current, saved);
      } catch (error) {
        preservePrevious.current ||= preserve;
        setStatus("dirty");
        const message = String(error).includes("The project changed")
          ? "其他窗口已修改这个项目。请先导出这份材料，再重新载入合并。"
          : `暂时无法保存。请检查磁盘空间和写入权限。\n${error}`;
        setSaveError(message);
        throw new Error(message);
      }
      current = latestProject.current;
    }
    return current;
  }, [applySavedProject, clearTimer, setStatus]);

  const editProject = useCallback((patch: Partial<Project>, preserve = false) => {
    const current = latestProject.current;
    if (!current) return;
    preservePrevious.current ||= preserve;
    const next = { ...current, ...patch };
    latestProject.current = next;
    setProject(next);
    setStatus("dirty");
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      void enqueue(async () => {
        if (latestProject.current?.id === next.id) await flush();
      }).catch(() => { /* persistent recovery actions are displayed by App */ });
    }, 500);
  }, [clearTimer, enqueue, flush, setStatus]);

  const isDirty = useCallback(() => status.current !== "saved", []);
  const save = useCallback(() => enqueue(flush), [enqueue, flush]);
  // The app can go away between an edit and its autosave (an error took it down): write that edit now.
  useEffect(() => () => {
    clearTimer();
    if (isDirty()) void save().catch(() => undefined);
  }, [clearTimer, isDirty, save]);
  useWindowClose(isDirty, save, onError, pendingSettings, hasRun);
  return { project, saveState, saveError, latestProject, status, replaceProject, enqueue, applySavedProject, flush, editProject };
}
