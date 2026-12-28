import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Play,
  Save,
  Square,
  X,
} from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { downloadDir, join } from "@tauri-apps/api/path";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { Dialog } from "./writing/Dialog";
import { NewProject } from "./writing/NewProject";
import { ReviewDialog } from "./writing/ReviewDialog";
import { ProseDialog } from "./writing/ProseDialog";
import { History } from "./writing/History";
import { HandoffDialog, type ImportMode } from "./writing/HandoffDialog";
import { exportName, issueHint, prefer, remember, toIntake } from "./writing/materials";
import type { Destination } from "./writing/review";
import type { Jump } from "./writing/MaterialEditor";
import { templateLabel } from "./types";
import { Sidebar } from "./components/Sidebar";
import {
  SEARCH_ICON,
  SIDEBAR_ICON,
  STUDIO_VIEWS,
  StudioCommandDialog,
  StudioIcon,
  VIEW_IDS,
  type StudioCommand,
} from "./components/StudioNavigation";
import { ViewBoundary } from "./components/ViewBoundary";
import { WorkspaceView } from "./components/WorkspaceView";
import { confirmAction } from "./confirmAction";
import { LOG_FLUSH_MS, LOG_WINDOW, mergeLogPage } from "./runLogs";
import { useProjectDraft } from "./useProjectDraft";
import { hasEditorChanges } from "./windowClose";
import type {
  EnvironmentStatus,
  NavTab,
  Materials,
  NewWritingProject,
  WritingSelection,
  Project,
  ProjectSummary,
  RunLogEntry,
  RunRecord,
  WorkspaceHandoff,
} from "./types";

const ArtifactsView = lazy(() => import("./components/ArtifactsView").then(m => ({ default: m.ArtifactsView })));
const LibraryView = lazy(() => import("./components/LibraryView").then(m => ({ default: m.LibraryView })));
const ResearchStudioView = lazy(() => import("./components/ResearchStudioView").then(m => ({ default: m.ResearchStudioView })));
const RunsView = lazy(() => import("./components/RunsView").then(m => ({ default: m.RunsView })));
const SettingsView = lazy(() => import("./components/SettingsView").then(m => ({ default: m.SettingsView })));

const STAGE_LABELS: Record<string, string> = {
  outline: "大纲",
  literature: "文献",
  plotting: "绘图",
  writing: "正文",
  refinement: "润色",
  completed: "收尾",
};

const SIDEBAR_PREF = "paper-orchestra.sidebar-collapsed";

function readSidebarPref() {
  try {
    return window.localStorage.getItem(SIDEBAR_PREF) === "1";
  } catch {
    return false;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("workspace");
  const [studioVisited, setStudioVisited] = useState(false);
  const [pendingSettings, setPendingSettings] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectLoading, setProjectLoading] = useState(true);
  const [projectError, setProjectError] = useState("");
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [logs, setLogs] = useState<RunLogEntry[]>([]);
  const [earlierLogs, setEarlierLogs] = useState(0);
  const [pagingLogs, setPagingLogs] = useState(false);
  const logRequest = useRef(0);
  /** Live lines not on the page yet. */
  const logBatch = useRef<RunLogEntry[]>([]);
  /** Bumped to go back to the newest stored page. */
  const [logReload, setLogReload] = useState(0);
  const logReloading = useRef(false);
  /** The log is being read (not following its end): keep every line in place. */
  const logHeld = useRef(false);
  const [envStatus, setEnvStatus] = useState<EnvironmentStatus | null>(null);
  const [envCheckFailed, setEnvCheckFailed] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarPref);
  const [commandOpen, setCommandOpen] = useState(false);
  const [runPending, setRunPending] = useState(false);
  const [panel, setPanel] = useState<"new" | "review" | "history" | "prose" | null>(null);
  const [jump, setJump] = useState<Jump>();
  const [creating, setCreating] = useState(false);
  const [handoff, setHandoff] = useState<WorkspaceHandoff>();
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 920px)").matches);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const creatingRef = useRef(false);
  const viewRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 920px)");
    function sync() { setCompact(media.matches); setDrawerOpen(false); }
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    viewRef.current?.scrollTo(0, 0);
    if (activeTab === "studio") setStudioVisited(true);
  }, [activeTab, selectedProjectId]);

  function navigate(target: Destination) {
    setPanel(null);
    setDrawerOpen(false);
    setJump({ target });
    setActiveTab(["local", "models", "models-custom", "scholar"].includes(target) ? "settings" : "workspace");
  }

  function showTab(tab: NavTab) {
    setDrawerOpen(false);
    setJump(undefined);
    setActiveTab(tab);
  }

  const selectedProjectIdRef = useRef<string | null>(null);
  const selectedRunIdRef = useRef<string | null>(null);
  const projectsRequest = useRef(0);
  const environmentRequest = useRef(0);
  const runPendingRef = useRef(false);

  const showToast = useCallback((msg: string, isError = false) => {
    const item = { msg, isError };
    setToast(item);
    window.setTimeout(() => {
      setToast((prev) => (prev === item ? null : prev));
    }, isError ? 9000 : 3500);
  }, []);

  /** Runs seen running in any project; the project list only knows each one's newest run. */
  const runningRuns = useRef(new Set<string>());
  const hasRun = useRef<() => boolean>(() => false);
  hasRun.current = () => runPendingRef.current || runningRuns.current.size > 0 ||
    runs.some((r) => r.status === "running") || projects.some((p) => p.lastRunStatus === "running");

  const {
    project, saveState, saveError, latestProject, status, replaceProject, enqueue, applySavedProject, flush, editProject,
  } = useProjectDraft(showToast, pendingSettings, hasRun);

  const handleProjectChange = editProject;

  const selectRun = useCallback((runId: string | null) => {
    if (selectedRunIdRef.current === runId) return;
    selectedRunIdRef.current = runId;
    setSelectedRunId(runId);
    logRequest.current++;
    setEarlierLogs(0);
    setPagingLogs(false);
    setLogs([]);
  }, []);

  const selectProject = useCallback((id: string | null, existing?: Project) => {
    if (id === selectedProjectIdRef.current) return;
    selectedProjectIdRef.current = id;
    setSelectedProjectId(id);
    if (id) remember("last-project", id);
    setPanel(null);
    setJump(undefined);
    replaceProject(existing ?? null);
    setProjectLoading(id !== null && !existing);
    setProjectError("");
    setRuns([]);
    selectRun(null);
  }, [replaceProject, selectRun]);

  const toggleSidebar = useCallback(() => {
    if (compact) setDrawerOpen((open) => !open);
    else setSidebarCollapsed((collapsed) => !collapsed);
  }, [compact]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PREF, sidebarCollapsed ? "1" : "0");
    } catch {
      // A blocked datastore does not prevent using the current window.
    }
  }, [sidebarCollapsed]);

  /**
   * "导出 Overleaf 包": asks where to save, zips the run's final LaTeX sources
   * there and resolves to the written path (null when cancelled or failed;
   * the outcome is reported with a toast either way).
   */
  const handleExportLatex = useCallback(
    async (run: RunRecord, opts?: { quietSuccess?: boolean }): Promise<string | null> => {
      const folder = run.runDir.split(/[\\/]/).filter(Boolean).pop() || "paper";
      const fileName = `${folder}_overleaf.zip`;
      let defaultPath = fileName;
      try {
        defaultPath = await join(await downloadDir(), fileName);
      } catch {
        // no Downloads folder: the dialog opens in its default location
      }
      try {
        const dest = await api.pickSaveFile(defaultPath, [
          { name: "ZIP 压缩包", extensions: ["zip"] },
        ]);
        if (!dest) return null;
        const written = await api.exportRunLatex(run.runDir, dest);
        if (!opts?.quietSuccess) showToast(`已导出 Overleaf 包：${written}`);
        return written;
      } catch (e) {
        showToast(`导出 Overleaf 包失败：${e}`, true);
        return null;
      }
    },
    [showToast]
  );

  const refreshEnv = useCallback(async (known?: EnvironmentStatus) => {
    const request = ++environmentRequest.current;
    try {
      const st = known ?? await api.checkEnvironment();
      if (request !== environmentRequest.current) return;
      setEnvStatus(st);
      setEnvCheckFailed(false);
    } catch {
      if (request === environmentRequest.current) setEnvCheckFailed(true);
    }
  }, []);

  const refreshProjects = useCallback(async () => {
    const request = ++projectsRequest.current;
    const list = await api.listProjects();
    if (request !== projectsRequest.current) return;
    setProjects(list);
    await enqueue(async () => {
      if (request !== projectsRequest.current) return;
      const current = selectedProjectIdRef.current;
      if (list.some((p) => p.id === current)) return;
      if (current && (status.current !== "saved" || hasEditorChanges())) return;
      const last = prefer("last-project");
      selectProject(list.find((item) => item.id === last)?.id ?? list[0]?.id ?? null);
      if (list.length === 0) { setProjectLoading(false); setProjectError(""); }
    });
  }, [enqueue, selectProject, status]);

  const refreshProjectList = useCallback(() => {
    void refreshProjects().catch((error) => showToast(String(error), true));
  }, [refreshProjects, showToast]);

  const refreshRunsForProject = useCallback(async (projectId: string, preferRunId?: string) => {
    const list = await api.listRuns(projectId);
    if (selectedProjectIdRef.current !== projectId) return;
    setRuns(list);
    const preferred = list.find((r) => r.id === preferRunId);
    const current = list.find((r) => r.id === selectedRunIdRef.current);
    selectRun((preferred ?? current ?? list[0])?.id ?? null);
  }, [selectRun]);

  // Initial bootstrap
  useEffect(() => {
    void refreshEnv();
    void refreshProjects().catch((error) => {
      setProjectLoading(false);
      setProjectError(`读取项目列表失败：${error}`);
    });
  }, [refreshEnv, refreshProjects]);

  useEffect(() => {
    const view = listen<NavTab>("paper-orchestra-show-view", ({ payload }) => {
      if (Object.prototype.hasOwnProperty.call(STUDIO_VIEWS, payload)) {
        if (hasEditorChanges()) {
          showToast("LaTeX 编辑器仍有未保存的修改，请保存后再切换面板。", true);
          return;
        }
        setActiveTab(payload);
        refreshProjectList();
      }
    });
    const updated = listen<string>("paper-orchestra-project-updated", async ({ payload: id }) => {
      try {
        await refreshProjects();
        await enqueue(async () => {
          if (id !== selectedProjectIdRef.current || status.current !== "saved") return;
          const current = await api.getProject(id);
          if (id === selectedProjectIdRef.current && status.current === "saved") replaceProject(current);
        });
      } catch (error) {
        showToast(String(error), true);
      }
    });
    const unlistenView = view.catch(() => undefined);
    const unlistenUpdated = updated.catch(() => undefined);
    return () => {
      void unlistenView.then((unlisten) => unlisten?.());
      void unlistenUpdated.then((unlisten) => unlisten?.());
    };
  }, [enqueue, refreshProjectList, refreshProjects, replaceProject, showToast, status]);

  // Load selected project details & runs
  useEffect(() => {
    if (!selectedProjectId) return;

    let cancelled = false;
    async function load() {
      if (!selectedProjectId) return;
      try {
        const [proj, runList] = await Promise.all([
          api.getProject(selectedProjectId),
          api.listRuns(selectedProjectId),
        ]);
        if (cancelled || selectedProjectIdRef.current !== selectedProjectId) return;
        if (!latestProject.current) replaceProject(proj);
        setRuns((current) => {
          const listedIds = new Set(runList.map((run) => run.id));
          return [...current.filter((run) => !listedIds.has(run.id)), ...runList];
        });
        if (!selectedRunIdRef.current) selectRun(runList[0]?.id ?? null);
        setProjectLoading(false);
        setProjectError("");
      } catch (e) {
        if (cancelled) return;
        setProjectLoading(false);
        setProjectError(`加载项目失败：${e}`);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [latestProject, replaceProject, selectRun, selectedProjectId]);

  async function loadEarlierLogs() {
    const before = logs[0]?.id;
    if (!selectedRunId || pagingLogs || !before || before < 0 || !earlierLogs) return;
    const seq = ++logRequest.current;
    setPagingLogs(true);
    try {
      const page = await api.getLogPage(selectedRunId, before);
      if (seq !== logRequest.current) return;
      setLogs((current) => [...page.entries, ...current]);
      setEarlierLogs(page.earlierCount);
    } catch (e) {
      if (seq === logRequest.current) showToast(`未能读取更早的日志：${e}`, true);
    } finally {
      if (seq === logRequest.current) setPagingLogs(false);
    }
  }

  // Load persisted logs when selected run changes
  useEffect(() => {
    if (!selectedRunId) return;
    let cancelled = false;
    // Stays set after a failure: the next line must not ask again.
    logReloading.current = true;
    api
      .getLogPage(selectedRunId)
      .then(({ entries: rows, earlierCount }) => {
        if (cancelled || selectedRunIdRef.current !== selectedRunId) return;
        logReloading.current = false;
        // An older page still on its way belongs above the lines replaced here.
        logRequest.current++;
        setPagingLogs(false);
        setEarlierLogs(earlierCount);
        // The page can already hold lines that wait in the batch.
        const waiting = logBatch.current.filter((row) => row.runId === selectedRunId);
        logBatch.current = [];
        setLogs((live) => mergeLogPage(rows, [...live, ...waiting]));
      })
      .catch((error) => {
        if (!cancelled) showToast(`读取历史日志失败：${error}`, true);
      });
    return () => {
      cancelled = true;
      logReloading.current = false;
    };
  }, [selectedRunId, logReload, showToast]);

  useEffect(() => {
    if (logs.length > LOG_WINDOW && !logHeld.current && !logReloading.current) setLogReload((n) => n + 1);
  }, [logs]);

  const holdLogs = useCallback((held: boolean) => { logHeld.current = held; }, []);

  // Live Tauri events for streaming logs & status updates
  useEffect(() => {
    let disposed = false;
    let logId = 0;
    let batchTimer = 0;
    let unlistenLog: (() => void) | null = null;
    let unlistenStatus: (() => void) | null = null;

    function showBatch() {
      batchTimer = 0;
      const rows = logBatch.current.filter((row) => row.runId === selectedRunIdRef.current);
      logBatch.current = [];
      if (rows.length > 0) setLogs((prev) => [...prev, ...rows]);
    }

    api
      .onRunLog((payload) => {
        if (!disposed && payload.runId === selectedRunIdRef.current) {
          logBatch.current.push({
            id: --logId,
            runId: payload.runId,
            stage: payload.stage,
            line: payload.line,
            createdAt: payload.createdAt,
          });
          batchTimer ||= window.setTimeout(showBatch, LOG_FLUSH_MS);
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenLog = fn;
      })
      .catch(() => {});

    api
      .onRunStatus((payload) => {
        if (disposed) return;
        const updated = payload.run;
        if (updated.status === "running") runningRuns.current.add(updated.id);
        else runningRuns.current.delete(updated.id);
        if (updated.projectId === selectedProjectIdRef.current) {
          setRuns((prev) => {
            const exists = prev.some((r) => r.id === updated.id);
            if (exists) {
              return prev.map((r) => (r.id === updated.id ? updated : r));
            }
            return [updated, ...prev];
          });
        }
        refreshProjectList();
        if (updated.status === "succeeded") {
          showToast("论文生成完成！可在「成果与 PDF」中预览或导出。");
        } else if (updated.status === "failed") {
          showToast(updated.errorMessage || "运行失败，请查看运行日志。", true);
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenStatus = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      window.clearTimeout(batchTimer);
      unlistenLog?.();
      unlistenStatus?.();
    };
  }, [refreshProjectList, showToast]);

  useEffect(() => {
    if (!project || saveState !== "saved") return;
    setProjects((current) => current.map((item) =>
      item.id === project.id
        ? {
            ...item,
            title: project.title,
            templateName: project.templateName,
            writerModel: project.writerModel,
            usePlotting: project.usePlotting,
            updatedAt: project.updatedAt,
          }
        : item
    ));
  }, [project, saveState]);

  const handleFlushSave = useCallback(() => {
    void enqueue(flush).catch((error) => showToast(String(error), true));
  }, [enqueue, flush, showToast]);

  const handleSelectProject = useCallback((id: string) => {
    setDrawerOpen(false);
    if (id === selectedProjectIdRef.current) { setActiveTab("workspace"); return; }
    void enqueue(async () => {
      await flush();
      selectProject(id);
      setActiveTab("workspace");
    }).catch((error) => showToast(String(error), true));
  }, [enqueue, flush, selectProject, showToast]);

  function handleCreateProject() {
    setDrawerOpen(false);
    if (!project && !projectLoading && !projectError && projects.length === 0) {
      showTab("workspace");
      requestAnimationFrame(() => document.getElementById("start-title")?.focus());
    } else setPanel("new");
  }

  async function createWritingProject(input: NewWritingProject | "example") {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    try {
      await enqueue(async () => {
        await flush();
        const created = input === "example" ? await api.importExample() : await api.createWritingProject(input);
        await openCreatedProject(created);
        setActiveTab("workspace");
        if (input !== "example") {
          remember("last-template", created.templateName);
          setJump({ target: "ideaMarkdown" });
        }
        showToast(input === "example" ? "已载入示例材料，未启动生成。" : "项目已创建。接下来的修改会自动保存在本机。");
      });
      refreshProjectList();
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  /** The current draft can change while a project is being created on disk. */
  async function openCreatedProject(created: Project) {
    projectsRequest.current++;
    setProjects((old) => [
      { ...created, runCount: 0, lastRunStatus: null }, ...old.filter((item) => item.id !== created.id),
    ]);
    try {
      await flush();
    } catch (error) {
      throw new Error(`新项目已创建，当前稿件未能保存，已留在原项目。${error}`);
    }
    selectProject(created.id, created);
  }

  async function handleExportMaterials() {
    const draft = latestProject.current;
    if (!draft) return;
    try {
      const path = await api.pickSaveFile(exportName(draft.title, new Date()), [{ name: "Markdown", extensions: ["md"] }]);
      if (!path) return;
      await api.exportMaterials(path, toIntake(draft));
      showToast("写作材料已导出。可用「导入填写单」重新读入文字。");
    } catch (e) { showToast(issueHint(e), true); }
  }

  async function keepVersion(label: string) {
    await enqueue(async () => {
      const draft = await flush();
      if (!draft || draft.id !== project?.id) throw new Error("请先打开原项目。");
      await api.keepDraftVersion(draft.id, draft.updatedAt, label);
    });
  }

  async function restoreVersion(patch: Partial<Materials>) {
    const expected = latestProject.current;
    await enqueue(async () => {
      if (!expected || latestProject.current !== expected || expected.id !== project?.id)
        throw new Error("当前内容已更新。请重新打开版本记录核对。");
      await flush();
      editProject(patch, true);
      await flush();
    });
    showToast("已恢复所选材料。替换前的文字可在版本记录里找回。");
  }

  async function handleDeleteProject(id: string, title: string) {
    if (!(await confirmAction(`删除「${title}」？\n\n这会永久删除写作材料、材料版本、附件关联和运行记录。原始图片和已生成的文件会保留。`))) return;
    void enqueue(async () => {
      await flush();
      await api.deleteProject(id);
      projectsRequest.current++;
      setProjects((current) => current.filter((item) => item.id !== id));
      if (selectedProjectIdRef.current === id) selectProject(null);
      showToast("已删除项目");
    }).then(refreshProjectList).catch((error) => showToast(String(error), true));
  }

  async function mutateFigures<T>(projectId: string, action: () => Promise<T>): Promise<T> {
    return enqueue(async () => {
      if (selectedProjectIdRef.current !== projectId) throw new Error("请在当前项目中编辑附件。");
      const before = await flush();
      if (!before || before.id !== projectId) throw new Error("请在当前项目中编辑附件。");
      const result = await action();
      const saved = await api.getProject(projectId);
      applySavedProject(before, saved);
      return result;
    });
  }

  async function handleAddFigure(sourcePath: string, caption: string) {
    if (!project) return;
    const fig = await mutateFigures(project.id, () => api.addProjectFigure(project.id, sourcePath, caption));
    showToast(`已添加附件：${fig.fileName}`);
  }

  async function handleDeleteFigure(figureId: string) {
    if (!project) return;
    await mutateFigures(project.id, () => api.deleteProjectFigure(figureId));
  }

  const activeRunForProject = useMemo(
    () => runs.find((r) => r.status === "running") ?? null,
    [runs]
  );
  const activeRunRef = useRef(activeRunForProject);
  activeRunRef.current = activeRunForProject;

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null,
    [runs, selectedRunId]
  );

  const runningProjectIds = useMemo(() => {
    const s = new Set<string>();
    for (const r of runs) {
      if (r.status === "running") s.add(r.projectId);
    }
    return s;
  }, [runs]);

  async function openRun(action: () => Promise<RunRecord>, projectId: string, message: string) {
    if (runPendingRef.current) return;
    runPendingRef.current = true;
    setRunPending(true);
    try {
      await enqueue(async () => {
        await flush();
        if (selectedProjectIdRef.current !== projectId) return;
        const run = await action();
        setRuns((current) => current.some((item) => item.id === run.id) ? current : [run, ...current]);
        selectRun(run.id);
        setActiveTab("runs");
        showToast(message);
        await refreshRunsForProject(projectId, run.id);
      });
    } catch (error) {
      showToast(String(error), true);
    } finally {
      runPendingRef.current = false;
      setRunPending(false);
    }
  }

  const reviewWriting = useCallback(async () => {
    const draft = await enqueue(flush);
    if (!draft || draft.id !== selectedProjectIdRef.current) throw new Error("请重新打开要检查的项目。");
    const request = ++environmentRequest.current;
    const review = await api.reviewWriting(draft.id);
    if (draft.id !== selectedProjectIdRef.current) throw new Error("项目已切换，请重新检查。");
    if (request === environmentRequest.current) {
      setEnvStatus(review.environment);
      setEnvCheckFailed(false);
    }
    if (review.revision !== draft.updatedAt) throw new Error("其他窗口已修改项目。请先重新载入项目，再检查。");
    return review;
  }, [enqueue, flush]);

  function handleStartRun(selection: WritingSelection) {
    if (!project || activeRunForProject || runPendingRef.current) return;
    setPanel(null);
    void openRun(() => api.startRun(project.id, selection), project.id, "已启动生成，可在这里查看进度");
  }

  async function handleStopRun(runId: string) {
    if (!(await confirmAction("停止本次生成？已写入的文件会保留，可以稍后从上次断点继续。"))) return;
    try {
      await api.stopRun(runId);
      showToast("已发送停止信号");
    } catch (e) {
      showToast(`停止失败：${e}`, true);
    }
  }

  async function handleResumeRun(runId: string) {
    if (!project || activeRunForProject || runPendingRef.current) return;
    if (!(await confirmAction("继续上次运行？会沿用上次的输入快照，之后编辑的材料不会带入。继续可能消耗模型额度。"))) return;
    // Another run can have started while the question was open.
    if (activeRunRef.current) { showToast("请先等待正在进行的生成结束。", true); return; }
    await openRun(() => api.resumeRun(runId), project.id, "已从最近断点恢复执行");
  }

  async function handleApplyHandoff(handoff: WorkspaceHandoff, mode: ImportMode) {
    await enqueue(async () => {
      const before = await flush();
      if (mode !== "new" && (!before || before.id !== project?.id))
        throw new Error("项目已切换，请重新核对要导入的项目。");
      const templates = envStatus?.templates ?? [];
      const targetTpl = templates.includes(handoff.recommendedTemplate)
        ? handoff.recommendedTemplate
        : before?.templateName || templates[0] || "cvpr2025";
      if (mode === "new" || !before) {
        const created = await api.createWritingProject({
          title: handoff.title || "科研工坊导入课题",
          templateName: targetTpl,
          ideaMarkdown: handoff.ideaMarkdown || "",
          experimentalLogMarkdown: handoff.experimentalLogMarkdown || "",
        });
        await openCreatedProject(created);
      } else {
        const append = mode === "append";
        const combine = (prior: string, update: string) => {
          if (!update?.trim() || update === prior) return prior;
          return append && prior.trim() ? `${prior}\n\n${update}` : update;
        };
        editProject({
          title: append ? before.title : handoff.title || before.title,
          templateName: append ? before.templateName : targetTpl,
          ideaMarkdown: combine(before.ideaMarkdown, handoff.ideaMarkdown),
          experimentalLogMarkdown: combine(before.experimentalLogMarkdown, handoff.experimentalLogMarkdown),
        }, true);
      }
      const saved = await flush();
      if (!saved) return;
      let missingFigures = 0;
      const attached = new Set(saved.figures.map((f) => f.sourcePath));
      for (const figPath of handoff.figurePaths || []) {
        if (attached.has(figPath)) continue;
        try {
          await api.addProjectFigure(saved.id, figPath, "Generated in Research Studio");
          attached.add(figPath);
        } catch {
          missingFigures++;
        }
      }
      if (handoff.figurePaths?.length) {
        applySavedProject(saved, await api.getProject(saved.id));
      }
      setActiveTab("workspace");
      showToast(missingFigures
        ? `课题与实验记录已导入，${missingFigures} 个附件导入失败。`
        : "已导入课题思路、实验记录和附件。", missingFigures > 0);
    });
    refreshProjectList();
  }

  async function handleDeleteRun(runId: string) {
    if (!project) return;
    if (!(await confirmAction(`移除「${project.title}」的这次运行记录和日志？已生成的文件会保留在磁盘上。`))) return;
    try {
      await api.deleteRun(runId);
      await refreshRunsForProject(project.id);
      refreshProjectList();
    } catch (error) {
      showToast(String(error), true);
    }
  }

  function retryProjectLoad() {
    setProjectError("");
    setProjectLoading(true);
    const id = selectedProjectIdRef.current;
    if (id) {
      void Promise.all([api.getProject(id), refreshRunsForProject(id)])
        .then(([loaded]) => {
          if (id !== selectedProjectIdRef.current) return;
          replaceProject(loaded);
          setProjectLoading(false);
        })
        .catch((error) => {
          if (id !== selectedProjectIdRef.current) return;
          setProjectLoading(false);
          setProjectError(`加载项目失败：${error}`);
        });
    } else {
      void refreshProjects().catch((error) => {
        setProjectLoading(false);
        setProjectError(`读取项目列表失败：${error}`);
      });
    }
  }

  function reloadActiveProject() {
    const id = selectedProjectIdRef.current;
    if (!id) return;
    void enqueue(async () => {
      if (selectedProjectIdRef.current !== id) return;
      const draft = latestProject.current;
      if (status.current !== "saved" && !(await confirmAction("重新载入会放弃这份未保存的修改。需要保留文字时，请先取消并导出副本。仍要重新载入吗？"))) return;
      const loaded = await api.getProject(id);
      if (latestProject.current !== draft) {
        showToast("载入期间有新的编辑，已保留当前稿件。");
        return;
      }
      replaceProject(loaded);
      setProjectError("");
      showToast("已载入数据库中的项目版本");
    }).catch((error) => showToast(`重新载入失败：${error}`, true));
  }

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || (!event.metaKey && !event.ctrlKey) || event.altKey || event.shiftKey ||
        event.isComposing || commandOpen) return;
      const modal = Array.from(document.querySelectorAll('[aria-modal="true"], dialog[open]'))
        .some((element) => element.getClientRects().length > 0);
      if (modal) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setCommandOpen(true);
      } else if (key === "b") {
        event.preventDefault();
        toggleSidebar();
      } else if (key === "s" && latestProject.current &&
        (activeTab === "workspace" || activeTab === "runs" || activeTab === "artifacts")) {
        event.preventDefault();
        handleFlushSave();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [activeTab, commandOpen, handleFlushSave, latestProject, toggleSidebar]);

  /** Offered when a page cannot be shown; the draft is written first. */
  function reloadWindow() {
    void enqueue(flush).then(() => window.location.reload(), (error) => showToast(String(error), true));
  }

  const shortcutModifier = /mac|iphone|ipad/i.test(navigator.platform) ? "⌘" : "Ctrl+";
  const commands: StudioCommand[] = [
    ...VIEW_IDS.map((id) => ({
      id: `view-${id}`,
      ...STUDIO_VIEWS[id],
      run: () => showTab(id),
    })),
    { id: "new-project", label: "新建项目", search: "new create project", run: handleCreateProject },
    ...(project ? [
      { id: "edit-idea", label: "编辑研究思路", search: "idea markdown", run: () => navigate("ideaMarkdown") },
      { id: "edit-log", label: "编辑实验记录", search: "experiments log", run: () => navigate("experimentalLogMarkdown") },
      { id: "review-inputs", label: "生成前检查", search: "check preflight", run: () => setPanel("review") },
      { id: "choose-template", label: "更换投稿模板", search: "template 会议 期刊", run: () => navigate("template") },
      { id: "attach", label: "添加图表附件", search: "figures images PDF", run: () => navigate("figures") },
      { id: "history", label: "材料版本记录", search: "history restore 恢复", run: () => setPanel("history") },
      { id: "prose", label: "推敲措辞", search: "写作 润色 套话 文字 prose lint", run: () => setPanel("prose") },
      { id: "export-materials", label: "导出写作材料", search: "export markdown backup 备份", run: handleExportMaterials },
      { id: "reload-project", label: "重新载入当前项目", search: "reload project", run: reloadActiveProject },
    ] : []),
    { id: "model-settings", label: "选择订阅或模型服务", search: "agent API provider", run: () => navigate("models") },
    {
      id: "toggle-sidebar",
      label: sidebarCollapsed ? "展开侧栏" : "收起侧栏",
      detail: `${shortcutModifier}B`,
      icon: SIDEBAR_ICON,
      run: toggleSidebar,
    },
    ...projects.map((item) => ({
      id: item.id,
      label: item.title || "未命名项目",
      detail: item.templateName,
      run: () => {
        handleSelectProject(item.id);
      },
    })),
  ];

  /** Settings, Studio and Library are cross-project pages (no project title box needed). */
  const projectHeader =
    project !== null && activeTab !== "settings" && activeTab !== "studio" && activeTab !== "library";

  const runningStageLabel = activeRunForProject
    ? STAGE_LABELS[activeRunForProject.currentStage] || activeRunForProject.currentStage || "准备中"
    : "";

  const sidebarHidden = compact ? !drawerOpen : sidebarCollapsed;
  const sidebar = (
      <Sidebar
        collapsed={!compact && sidebarCollapsed}
        activeTab={activeTab}
        onSelectTab={showTab}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
        envStatus={envStatus}
        envCheckFailed={envCheckFailed}
        runningProjectIds={runningProjectIds}
      />

  );
  const startForm = {
    projects, templates: envStatus?.templates ?? [], onCreate: createWritingProject,
    canUseExample: Boolean(envStatus?.cliScriptExists), onSettings: () => navigate("local"),
  };
  return (
    <div className={`app-shell${!compact && sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      {!compact ? sidebar : drawerOpen && (
        <Dialog title="项目和导航" className="navigation-dialog" onClose={() => setDrawerOpen(false)}>
          {sidebar}
        </Dialog>
      )}
      <main className="main-area" aria-label={STUDIO_VIEWS[activeTab].label}>
        <h1 className="writing-sr">{projectHeader ? project?.title || "未命名论文" : STUDIO_VIEWS[activeTab].label}</h1>
        <p className="writing-sr" role="status">{runningStageLabel && `正在生成：${runningStageLabel}`}</p>
        <header className="topbar">
          <div className="topbar-title-group">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label={sidebarHidden ? "展开侧栏" : "收起侧栏"}
              aria-controls={compact ? undefined : "sidebar-projects-and-environment"}
              aria-expanded={!sidebarHidden}
              title={`${sidebarHidden ? "展开" : "收起"}侧栏（${shortcutModifier}B）`}
              onClick={toggleSidebar}
            >
              <StudioIcon source={SIDEBAR_ICON} />
            </button>
            <div className="topbar-heading">
              <div className="topbar-eyebrow">
                {projectHeader && project ? (
                  <>
                    <span>{STUDIO_VIEWS[activeTab].label}</span>
                    <span className="topbar-eyebrow-sep" aria-hidden="true">
                      /
                    </span>
                    <span>{templateLabel(project.templateName)}</span>
                  </>
                ) : (
                  <span>PaperOrchestra Studio</span>
                )}
              </div>
              {projectHeader && project ? (
                <input
                  className="project-title-input"
                  value={project.title}
                  onChange={(e) => handleProjectChange({ title: e.target.value })}
                  placeholder="输入项目名称…"
                  aria-label="项目名称"
                />
              ) : (
                <div className="topbar-title">
                  {activeTab === "settings" || activeTab === "studio" || activeTab === "library"
                    ? STUDIO_VIEWS[activeTab].label
                    : "论文写作工作台"}
                </div>
              )}
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-ghost topbar-command"
              onClick={() => setCommandOpen(true)}
              aria-haspopup="dialog"
              aria-label={`快速跳转（${shortcutModifier}K）`}
              title={`快速跳转（${shortcutModifier}K）`}
            >
              <StudioIcon source={SEARCH_ICON} /> <span>快速跳转</span>
              <kbd>{shortcutModifier}K</kbd>
            </button>
            {!projectHeader && activeRunForProject && (
              <button
                type="button"
                className="run-indicator"
                onClick={() => setActiveTab("runs")}
                title="查看运行日志"
              >
                <Loader2 size={13} className="spin" />
                生成中 · {runningStageLabel}
              </button>
            )}
            {projectHeader && project && (
              <>
                <span
                  className={`save-state save-state-${saveState}`}
                  role="status"
                  aria-live="polite"
                >
                  {saveState === "saving" ? (
                    <Loader2 size={13} className="spin" />
                  ) : saveState === "dirty" ? (
                    <span className="dot dot-warn" />
                  ) : (
                    <Check size={13} />
                  )}
                  {saveState === "saving" ? "保存中…" : saveError ? "保存失败" : saveState === "dirty" ? "等待保存" : "已保存在本机"}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost project-save"
                  aria-label="保存项目"
                  onClick={handleFlushSave}
                  disabled={saveState === "saving"}
                  title={`保存到本地数据库（${shortcutModifier}S）`}
                >
                  <Save size={14} strokeWidth={1.75} /> <span>保存</span>
                </button>
                <span className="topbar-sep" aria-hidden="true" />
                {activeRunForProject ? (
                  <>
                    <button
                      type="button"
                      className="run-indicator"
                      onClick={() => setActiveTab("runs")}
                      title="查看运行日志"
                    >
                      <Loader2 size={13} className="spin" />
                      生成中 · {runningStageLabel}
                    </button>
                    {/* The run header on the runs page has its own stop button. */}
                    {!(activeTab === "runs" && selectedRun?.id === activeRunForProject.id) && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => handleStopRun(activeRunForProject.id)}
                      >
                        <Square size={12} fill="currentColor" /> 停止生成
                      </button>
                    )}
                  </>
                ) : (
                  <button type="button" className="btn btn-primary" aria-haspopup="dialog" onClick={() => setPanel("review")} disabled={runPending}>
                    {runPending ? <Loader2 size={13} className="spin" /> : <Play size={13} fill="currentColor" />}
                    {runPending ? "启动中…" : "检查并生成"}
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {pendingSettings && activeTab !== "settings" && (
          <div className="settings-pending" role="status">
            <span>有未保存的设置。本次生成仍会使用上次保存的配置。</span>
            <button type="button" className="btn btn-sm" onClick={() => showTab("settings")}>返回设置</button>
          </div>
        )}
        {saveError && (
          <div role="alert" className="draft-recovery">
            <div><strong>修改仍在当前窗口</strong><p>{saveError}</p></div>
            <button type="button" className="btn btn-sm" onClick={handleFlushSave}>重试保存</button>
            <button type="button" className="btn btn-sm" onClick={handleExportMaterials}>导出材料副本</button>
            <button type="button" className="btn btn-sm" onClick={reloadActiveProject}>重新载入</button>
          </div>
        )}
        <section className="view-scroll" ref={viewRef}>
          {(activeTab === "studio" || studioVisited) && <div hidden={activeTab !== "studio"}>
            <ViewBoundary onReload={reloadWindow}>
            <Suspense fallback={<p role="status">正在打开科研工坊…</p>}>
              <ResearchStudioView onApplyHandoff={setHandoff} onToast={showToast} />
            </Suspense>
            </ViewBoundary>
          </div>}
          {(activeTab === "settings" || pendingSettings) && <div hidden={activeTab !== "settings"}>
            <ViewBoundary onReload={reloadWindow}>
            <Suspense fallback={<p role="status">正在打开环境设置…</p>}>
              <SettingsView onEnvUpdated={refreshEnv} onToast={showToast} onPending={setPendingSettings}
                jump={activeTab === "settings" ? jump : undefined} />
            </Suspense>
            </ViewBoundary>
          </div>}
          <ViewBoundary resetKey={`${activeTab} ${selectedProjectId} ${selectedRun?.id}`} onReload={reloadWindow}>
          <Suspense fallback={<p role="status">正在打开{STUDIO_VIEWS[activeTab].label}…</p>}>
          {activeTab === "studio" || activeTab === "settings" ? null : activeTab === "library" ? (
            <LibraryView activeProjectId={selectedProjectId} onToast={showToast} />
          ) : projectError ? (
            <div className="card empty-state" role="alert">
              <p>{projectError}</p>
              <button type="button" className="btn" onClick={retryProjectLoad}>重试</button>
            </div>
          ) : projectLoading && !project ? (
            <div className="card empty-state" role="status">正在读取本地项目…</div>
          ) : !project ? (
            <NewProject {...startForm} />
          ) : activeTab === "workspace" ? (
            <WorkspaceView
              key={project.id}
              project={project}
              templates={envStatus?.templates ?? []}
              envStatus={envStatus}
              onChange={handleProjectChange}
              onAddFigure={handleAddFigure}
              onDeleteFigure={handleDeleteFigure}
              onEnvUpdated={refreshEnv}
              jump={jump}
              onNavigate={navigate}
              onHistory={() => setPanel("history")}
              onProse={() => setPanel("prose")}
              onExport={handleExportMaterials}
              onReview={() => activeRunForProject ? showTab("runs") : setPanel("review")}
              lastRun={activeRunForProject ?? runs[0]}
              onOpenRun={(run) => {
                selectRun(run.id);
                showTab(run.status === "succeeded" ? "artifacts" : "runs");
              }}
              onToast={showToast}
            />
          ) : activeTab === "runs" ? (
            <RunsView
              runs={runs}
              selectedRunId={selectedRunId}
              onSelectRun={selectRun}
              logs={logs}
              earlierLogs={earlierLogs}
              pagingLogs={pagingLogs}
              onEarlierLogs={loadEarlierLogs}
              onHoldLogs={holdLogs}
              onStopRun={handleStopRun}
              onResumeRun={handleResumeRun}
              resumeBlocked={Boolean(activeRunForProject) || runPending}
              onNavigate={(target) => target === "workspace" || target === "artifacts" ? showTab(target) : navigate(target)}
              onDeleteRun={handleDeleteRun}
              onOpenArtifacts={(runId) => {
                selectRun(runId);
                setActiveTab("artifacts");
              }}
              onExportLatex={handleExportLatex}
            />
          ) : (
            <ArtifactsView key={selectedRun?.id} run={selectedRun} projectTitle={project.title}
              onWorkspace={() => showTab("workspace")} onExportLatex={handleExportLatex} onToast={showToast} />
          )}
          </Suspense>
          </ViewBoundary>
        </section>
      </main>

      {handoff && <HandoffDialog current={project} handoff={handoff} onClose={() => setHandoff(undefined)}
        onApply={(mode) => handleApplyHandoff(handoff, mode)} />}
      {panel === "new" && <Dialog title="新建项目" onClose={() => setPanel(null)} busy={creating}>
        <NewProject {...startForm} onCancel={() => setPanel(null)} />
      </Dialog>}
      {panel === "review" && project && <ReviewDialog key={project.id} project={project}
        pendingSettings={pendingSettings}
        busy={runPending} alreadyRunning={Boolean(activeRunForProject)} onClose={() => setPanel(null)}
        onReview={reviewWriting} onFix={navigate} onStart={handleStartRun} />}
      {panel === "history" && project && <History key={project.id} project={project}
        onClose={() => setPanel(null)} onKeep={keepVersion} onRestore={restoreVersion} />}
      {panel === "prose" && project && <ProseDialog key={project.id} draft={project}
        onClose={() => setPanel(null)} onLocate={(cue) => {
          setPanel(null);
          setActiveTab("workspace");
          setJump({ target: cue.field, selection: [cue.start, cue.end] });
        }} />}

      <StudioCommandDialog open={commandOpen} onClose={() => setCommandOpen(false)} commands={commands} />

      {toast && (
        <div
          key={toast.msg}
          className={`toast ${toast.isError ? "toast-error" : "toast-info"}`}
          role={toast.isError ? "alert" : "status"}
          aria-live={toast.isError ? "assertive" : "polite"}
        >
          <span className="toast-icon">
            {toast.isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          </span>
          <span className="toast-msg">{toast.msg}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="关闭提示"
            onClick={() => setToast(null)}
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
