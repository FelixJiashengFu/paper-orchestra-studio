import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ChevronRight, Pin, Plus, Star, Trash2, X } from "lucide-react";
import { useState } from "react";
import { templateLabel, type EnvironmentStatus, type NavTab, type ProjectSummary } from "../types";
import { prefer, remember } from "../writing/materials";
import { AGENTS } from "../writing/review";
import { BrandMark } from "./BrandMark";
import { SEARCH_ICON, STUDIO_VIEWS, StudioIcon, VIEW_IDS } from "./StudioNavigation";

interface SidebarProps {
  collapsed: boolean;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: (id: string, title: string) => void;
  envStatus: EnvironmentStatus | null;
  envCheckFailed: boolean;
  runningProjectIds: Set<string>;
}

export function Sidebar({
  collapsed,
  activeTab,
  onSelectTab,
  projects,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  envStatus,
  envCheckFailed,
  runningProjectIds,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [pins, setPins] = useState(() => new Set(prefer("pinned-projects").split(",").filter(Boolean)));

  function pin(id: string) {
    const next = new Set(projects.map((p) => p.id).filter((key) => pins.has(key)));
    if (pins.has(id)) next.delete(id);
    else next.add(id);
    setPins(next);
    remember("pinned-projects", [...next].join(","));
  }

  const filtered = projects.filter((p) =>
    [p.title, p.templateName, templateLabel(p.templateName)].some((value) =>
      value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    )
  ).sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id)) || b.updatedAt.localeCompare(a.updatedAt));

  const providerCount = envStatus?.configuredProviders?.length ?? 0;
  const agent = envStatus?.hostAgent && AGENTS[envStatus.hostAgent];
  /** A broken providers.json makes every run fail, whatever keys are set. */
  const providersJsonBroken = Boolean(envStatus?.providersJsonError);
  const hasModelKey =
    !providersJsonBroken &&
    Boolean(
      envStatus?.hasAnthropicKey ||
        envStatus?.hasDeepseekKey ||
        envStatus?.hasGeminiKey ||
        envStatus?.hasVertexAi ||
        envStatus?.hasOpenaiKey ||
        providerCount > 0
    );
  const scholarCount = envStatus?.scholarSources?.length;

  const selectedIsRunning = Boolean(
    selectedProjectId && runningProjectIds.has(selectedProjectId)
  );

  const checking = envStatus === null && !envCheckFailed;
  const cliReady = Boolean(envStatus?.cliScriptExists && envStatus?.pythonExists);
  const latexReady = Boolean(envStatus?.pdflatexAvailable && envStatus?.bibtexAvailable);

  return (
    <aside className="sidebar" aria-label="导航与项目">
      <div className="sidebar-brand">
        <div className="brand-title-wrap">
          <div className="brand-badge" aria-hidden="true">
            <BrandMark size={22} />
          </div>
          {!collapsed && (
            <div className="brand-text">
              <div className="brand-title">PaperOrchestra</div>
              <div className="brand-subtitle">Studio · 论文写作工作台</div>
            </div>
          )}
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="主导航">
        {VIEW_IDS.map((id) => {
          const item = STUDIO_VIEWS[id];
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`nav-btn ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              onClick={() => onSelectTab(id)}
            >
              <span className="nav-btn-left">
                <StudioIcon source={item.icon} />
                {!collapsed && <span>{item.label}</span>}
              </span>
              {id === "runs" && selectedIsRunning && (
                <span className="nav-live" title="当前项目正在生成" role="img" aria-label="当前项目正在生成" />
              )}
            </button>
          );
        })}
      </nav>

      <div id="sidebar-projects-and-environment" className="sidebar-details" hidden={collapsed}>
        <div className="sidebar-projects-header">
          <span className="sidebar-section-label">
            项目
            <span className="sidebar-count">{projects.length}</span>
          </span>
          <div className="sidebar-project-actions">
            <button
              type="button"
              className="icon-btn-dark is-primary"
              title="新建项目"
              onClick={onCreateProject}
            >
              <Plus size={13} />
              新建
            </button>
          </div>
        </div>

        <div className="sidebar-search">
          <div className="sidebar-search-box">
            <span className="sidebar-search-icon"><StudioIcon source={SEARCH_ICON} /></span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索项目或模板"
              aria-label="搜索项目或模板"
            />
            {query && (
              <button
                type="button"
                className="sidebar-search-clear"
                aria-label="清除搜索"
                onClick={() => setQuery("")}
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="project-list" role={filtered.length ? "list" : undefined} aria-label={filtered.length ? "论文项目" : undefined}>
          {filtered.length === 0 ? (
            <div className="project-list-empty" role="status">
              {projects.length === 0 ? "新项目会保存在这里" : "没有匹配的项目"}
            </div>
          ) : (
            filtered.map((p) => {
              const isActive = p.id === selectedProjectId;
              const isRunning = runningProjectIds.has(p.id) || p.lastRunStatus === "running";
              return (
                <div
                  key={p.id}
                  role="listitem"
                  className={`project-item ${isActive ? "active" : ""}`}
                >
                  <button
                    type="button"
                    className="project-item-main"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => onSelectProject(p.id)}
                  >
                    <span className="project-item-title">{p.title || "未命名项目"}</span>
                    <span className="project-item-meta">
                      <span className="project-meta-text" title={templateLabel(p.templateName)}>
                        {templateLabel(p.templateName)}
                      </span>
                      {isRunning ? (
                        <span className="project-status is-running">
                          <span className="dot dot-live" />
                          运行中
                        </span>
                      ) : p.lastRunStatus === "succeeded" ? (
                        <span className="project-status is-succeeded">已完成</span>
                      ) : p.lastRunStatus === "failed" ? (
                        <span className="project-status is-failed">失败</span>
                      ) : <span className="project-status">{p.runCount ? "已停止" : "草稿"}</span>}
                    </span>
                  </button>
                  <button
                    type="button" className="project-pin-btn" aria-pressed={pins.has(p.id)}
                    title={pins.has(p.id) ? "取消置顶" : "置顶项目"}
                    aria-label={`置顶「${p.title}」`} onClick={() => pin(p.id)}
                  ><Pin size={14} fill={pins.has(p.id) ? "currentColor" : "none"} /></button>
                  <button
                    type="button"
                    className="project-delete-btn"
                    disabled={isRunning}
                    title={isRunning ? "请先停止生成" : "删除项目"}
                    aria-label={`删除项目「${p.title}」`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(p.id, p.title);
                    }}
                  >
                    <Trash2 size={13} strokeWidth={1.75} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="sidebar-footer">
          <a
            className="sidebar-footer-link sidebar-star"
            href="https://github.com/FelixJiashengFu/paper-orchestra-studio"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              if (!isTauri()) return;
              event.preventDefault();
              const url = event.currentTarget.href;
              void openUrl(url).catch(() => window.prompt("请复制链接，在浏览器中打开 GitHub", url));
            }}
          >
            <Star size={14} aria-hidden="true" /> 在 GitHub 上点星
          </a>
          <div className="sidebar-footer-head">
            <span className="sidebar-section-label">运行环境</span>
            <button
              type="button"
              className="sidebar-footer-link"
              onClick={() => onSelectTab("settings")}
            >
              详情
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="health-row">
            <span className="health-label">
              <span className={`dot ${checking ? "dot-idle" : cliReady ? "dot-ok" : "dot-err"}`} />
              Python 与 CLI
            </span>
            <span className="health-value">
              {checking ? "检测中…" : envCheckFailed ? "检测失败" : cliReady ? "已就绪" : "未就绪"}
            </span>
          </div>
          <div className="health-row">
            <span className="health-label">
              <span className={`dot ${checking ? "dot-idle" : latexReady ? "dot-ok" : "dot-warn"}`} />
              LaTeX 编译
            </span>
            <span className="health-value">
              {checking
                ? "检测中…"
                : envCheckFailed
                ? "检测失败"
                : !envStatus?.pdflatexAvailable
                ? "缺失"
                : !envStatus?.bibtexAvailable
                ? "缺 bibtex"
                : "可用"}
            </span>
          </div>
          <div className="health-row">
            <span className="health-label">
              <span
                className={`dot ${
                  checking || envCheckFailed ? "dot-idle" : providersJsonBroken ? "dot-err" : agent ? "dot-idle" : hasModelKey ? "dot-ok" : "dot-warn"
                }`}
              />
              写作模型
            </span>
            <span className="health-value">
              {checking
                ? "检测中…"
                : envCheckFailed
                ? "检测失败"
                : providersJsonBroken
                ? "providers.json 有误"
                : agent
                ? agent
                : !hasModelKey
                ? "生成前检查"
                : providerCount > 0
                ? `${providerCount} 个服务商`
                : "已配置"}
            </span>
          </div>
          {scholarCount !== undefined && (
            <div className="health-row">
              <span className="health-label">
                <span className={`dot ${scholarCount > 0 ? "dot-ok" : "dot-warn"}`} />
                文献检索
              </span>
              <span className="health-value">
                {scholarCount > 0 ? `${scholarCount} 个来源` : "未启用"}
              </span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
