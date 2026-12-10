import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { Project } from "./types";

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

export function useProjectDraft(onError: (message: string, isError?: boolean) => void) {
  const [project, setProject] = useState<Project | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const latestProject = useRef<Project | null>(null);
  const status = useRef<SaveState>("saved");
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef(Promise.resolve());

  const clearTimer = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  useEffect(() => clearTimer, [clearTimer]);

  const setStatus = useCallback((next: SaveState) => {
    status.current = next;
    setSaveState(next);
  }, []);

  const replaceProject = useCallback((next: Project | null) => {
    clearTimer();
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
    const next = { ...saved, ...newerEdits };
    latestProject.current = next;
    setProject(next);
    setStatus(Object.keys(newerEdits).length > 0 ? "dirty" : "saved");
  }, [replaceProject, setStatus]);

  // Call from inside the queue for actions that must follow the last edit.
  const flush = useCallback(async () => {
    clearTimer();
    let current = latestProject.current;
    while (current && status.current !== "saved") {
      setStatus("saving");
      try {
        const saved = await api.saveProject({
          id: current.id,
          expectedUpdatedAt: current.updatedAt,
          ...editableFields(current),
        });
        applySavedProject(current, saved);
      } catch (error) {
        setStatus("dirty");
        throw new Error(`保存失败：${error}`);
      }
      current = latestProject.current;
    }
    return current;
  }, [applySavedProject, clearTimer, setStatus]);

  const editProject = useCallback((patch: Partial<Project>) => {
    const current = latestProject.current;
    if (!current) return;
    const next = { ...current, ...patch };
    latestProject.current = next;
    setProject(next);
    setStatus("dirty");
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      void enqueue(async () => {
        if (latestProject.current?.id === next.id) await flush();
      }).catch((error) => onError(String(error), true));
    }, 500);
  }, [clearTimer, enqueue, flush, onError, setStatus]);

  return { project, saveState, latestProject, status, replaceProject, enqueue, applySavedProject, flush, editProject };
}
