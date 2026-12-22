import { esc, showToast } from "./shared-app";

// Original CSS surfaces using Particle HIVE's palette families (see THIRD_PARTY_NOTICES).
type Theme = [string, string, "dark" | "light", string, string, string, string, string];
export const THEMES: Theme[] = [
  ["navy", "深空", "dark", "#131b2b", "#0d1320", "#080b10", "#71c9ff", "glow"],
  ["graphite", "石墨", "dark", "#222327", "#18191c", "#0f1012", "#b6cadf", "grain"],
  ["abyss", "深海", "dark", "#0b2c3a", "#06192a", "#020a10", "#6ce5d0", "glow"],
  ["nebula", "星云", "dark", "#26133d", "#140a24", "#07040f", "#cebaff", "stars"],
  ["blueprint", "蓝图", "dark", "#14507f", "#0e3a66", "#0a2a4d", "#95e2ff", "grid"],
  ["lab", "实验室", "light", "#f7f9fc", "#eef2f7", "#e2e8ef", "#1762ae", "grid"],
  ["rice", "宣纸", "light", "#f3efe6", "#f4f1ea", "#e6ded0", "#ac482b", "grain"],
  ["snow", "雪白", "light", "#f6f7f9", "#fff", "#ebeff4", "#215ab0", "plain"],
  ["mist", "青雾", "light", "#e5ecea", "#e8f2ee", "#d9e8e4", "#00685e", "glow"],
  ["sand", "砂岩", "light", "#eae1d0", "#f3eadc", "#e5d9c5", "#84520a", "grain"],
  ["ink", "墨夜", "dark", "#12151b", "#16191e", "#0c0f12", "#a9c4d8", "plain"],
  ["pine", "松烟", "dark", "#1e2126", "#182222", "#0f1a1b", "#85d3bd", "grain"],
  ["dawn", "晨曦", "light", "#fbf7f0", "#f5e4d3", "#e7d8de", "#9f3c35", "glow"],
  ["dusk", "暮色", "dark", "#1a1d2c", "#2e2a42", "#473644", "#e9b9da", "glow"],
  ["mountain", "远山", "light", "#eef3f1", "#d3dfdc", "#b4c6c5", "#155a50", "plain"],
  ["sea", "海盐", "light", "#f4fafc", "#ddecf2", "#c9e0ea", "#12617a", "grain"],
  ["voyage", "夜航", "dark", "#08101c", "#102238", "#17304a", "#86cfff", "stars"],
  ["aurora", "极光", "dark", "#0a121d", "#12313a", "#1b243a", "#79efd2", "glow"],
  ["linen", "亚麻", "light", "#eae4d7", "#e6dfd0", "#ddd5c4", "#8d4f0d", "grain"],
  ["paper", "书页", "light", "#efe9dc", "#ebe4d5", "#e3dbc9", "#765038", "grain"],
  ["marble", "大理石", "light", "#e8eaec", "#dee1e5", "#cfd4d9", "#1b5b99", "glow"],
  ["wood", "木桌", "dark", "#2b211a", "#33271e", "#3a2c22", "#ffd28d", "wood"],
  ["stone", "水磨石", "light", "#e7e4df", "#dcd8d0", "#c8c2b8", "#815540", "stars"],
  ["coal", "炭黑", "dark", "#191a1d", "#1e2024", "#24262b", "#b9c9db", "grid"],
  ["starry", "星空", "dark", "#0c1220", "#121c33", "#1b2947", "#98c6ff", "stars"],
  ["candle", "烛光", "dark", "#1e1612", "#2e2118", "#4a311e", "#fccc8d", "glow"],
  ["rain", "雨窗", "dark", "#17212b", "#1f2e3b", "#2b3e4f", "#a6d7ff", "rain"],
  ["tundra", "苔原", "dark", "#182220", "#20302c", "#2b3d38", "#a2e7be", "grain"],
  ["sunset", "落日", "dark", "#281d27", "#4b2a33", "#7a4236", "#ffb397", "glow"],
  ["blank", "留白", "light", "#f2f1ee", "#eeede9", "#e5e3dd", "#4e5967", "plain"],
];

export function recall(key: string, fallback = ""): string {
  try {
    return localStorage.getItem("po.studio." + key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function remember(key: string, value: string): void {
  try {
    localStorage.setItem("po.studio." + key, value);
  } catch {
    /* sandboxed hosts keep session state */
  }
}

const paths: Record<string, string> = {
  menu: "M3 4h18v16H3zM9 4v16",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  refresh: "M20 10a8 8 0 1 0-2 7M20 4v6h-6",
  inspector: "M3 4h18v16H3zM15 4v16",
  paint: "M12 3a9 9 0 1 0 0 18c4 0-1-5 3-5 8 0 8-12-3-13M7 11h.5M10 7h.5M15 7h.5M17 11h.5",
  network:
    "M9 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0M2 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M16 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M10 9l-4 6m8-6 4 6M8 18h8",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  reset: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  close: "M6 6l12 12M18 6 6 18",
  swap: "M4 8h16l-5-5M20 16H4l5 5",
  tree: "M3 3h7v7H3zM14 14h7v7h-7zM6 10v7h8M14 4h7v5h-7zM10 6h4",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  eye: "M2 12Q12-3 22 12Q12 27 2 12ZM9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
  chart: "M3 3v18h18M7 16l5-6 4 3 5-8",
};
export function icon(name: string, size = 16): string {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

export function action(id: string, glyph: string, label: string, text = ""): string {
  return `<button class="studio-icon" type="button" id="${id}" title="${esc(label)}" aria-label="${esc(label)}">${icon(glyph)}${text}</button>`;
}

let theme = recall("theme", "auto");
let systemTheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
function applyTheme() {
  const active = THEMES.find((t) => t[0] === theme) ?? THEMES[systemTheme === "dark" ? 0 : 6];
  const [id, , mode, a, b, c, accent, pattern] = active;
  const root = document.documentElement;
  Object.assign(root.dataset, { theme: mode, studio: id, pattern });
  for (const [name, value] of Object.entries({ a, b, c, accent }))
    root.style.setProperty("--studio-" + name, value);
  root.style.colorScheme = mode;
}
export function hostTheme(mode?: string) {
  if (mode === "light" || mode === "dark") systemTheme = mode;
  applyTheme();
}
applyTheme();

export function openDialog(title: string, html: string): HTMLDialogElement {
  const panel = document.createElement("dialog");
  panel.className = "studio-dialog";
  panel.setAttribute("aria-label", title);
  panel.innerHTML = `<div class="studio-dialog-head"><h2>${esc(title)}</h2>${action("studio-close", "close", "关闭")}</div>${html}`;
  document.body.appendChild(panel);
  panel.querySelector("#studio-close")!.addEventListener("click", () => panel.close());
  panel.addEventListener("close", () => panel.remove(), { once: true });
  panel.addEventListener("click", (e) => {
    if (
      e.target === panel &&
      (e.clientX < panel.getBoundingClientRect().left ||
        e.clientX > panel.getBoundingClientRect().right ||
        e.clientY < panel.getBoundingClientRect().top ||
        e.clientY > panel.getBoundingClientRect().bottom)
    )
      panel.close();
  });
  panel.showModal();
  return panel;
}

export function appearance() {
  const panel = openDialog(
    "外观",
    `<div class="look-filter" role="group" aria-label="主题选择">
    <button class="chip" data-look="auto">跟随宿主</button><span class="look-filter-hint">30 种配色 · 深色与浅色</span>
    </div><div class="looks">${THEMES.map(
      ([
        key,
        name,
        mode,
        a,
        b,
        c,
        accent,
      ]) => `<button type="button" data-look="${key}" aria-pressed="${theme === key}">
    <i style="background:linear-gradient(135deg,${a},${b},${c});color:${accent}"><b></b><b></b><b></b></i><span>${name}</span></button>`,
    ).join("")}</div>`,
  );
  const options = panel.querySelectorAll<HTMLButtonElement>("[data-look]");
  options.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.look === theme));
    btn.onclick = () => {
      theme = btn.dataset.look!;
      remember("theme", theme);
      applyTheme();
      options.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    };
  });
}
export type Command = { label: string; detail: string; run: () => void; keywords?: string };
export function commandMenu(items: Command[]) {
  if (document.querySelector("dialog[open],.po-modal")) return;
  const panel = openDialog(
    "快速查找",
    `<input id="studio-keyword" type="search" autocomplete="off" placeholder="输入项目、功能、工具名或操作…" aria-label="搜索工作台"><div class="command-list"></div>`,
  );
  const input = panel.querySelector<HTMLInputElement>("input")!;
  const list = panel.querySelector<HTMLElement>(".command-list")!;
  let current: Command[] = [],
    cursor = 0;
  const execute = (index: number) => {
    const chosen = current[index];
    if (chosen) {
      panel.close();
      chosen.run();
    }
  };
  const update = () => {
    const q = input.value.trim().toLowerCase().split(/\s+/);
    current = items
      .filter((i) => q.every((term) => [i.label, i.detail, i.keywords].join(" ").toLowerCase().includes(term)))
      .slice(0, 60);
    cursor = 0;
    list.innerHTML =
      current
        .map(
          (i, k) =>
            `<button type="button" data-idx="${k}" aria-current="${k === 0}"><b>${esc(i.label)}</b><small>${esc(i.detail)}</small></button>`,
        )
        .join("") || "<p>未找到匹配项</p>";
    list.querySelectorAll<HTMLButtonElement>("button").forEach((btn, i) => (btn.onclick = () => execute(i)));
  };
  input.addEventListener("input", update);
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      execute(cursor);
      return;
    }
    if (!current.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + current.length) % current.length;
    Array.from(list.children).forEach((node, i) => node.setAttribute("aria-current", String(i === cursor)));
    list.children[cursor]?.scrollIntoView({ block: "nearest" });
  };
  update();
  input.focus();
}

export function bindStudio(commands: () => Command[]) {
  const open = () => commandMenu(commands());
  document.getElementById("studio-look")?.addEventListener("click", appearance);
  document.getElementById("studio-search")?.addEventListener("click", open);
  document.onkeydown = (event) => {
    if (event.isComposing || document.querySelector("dialog[open]")) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      const button = document.querySelector<HTMLButtonElement>("#ep-save, #ltx-save");
      if (button) { event.preventDefault(); button.click(); }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      open();
    }
    if (event.key === "Escape" && !document.querySelector("dialog[open]"))
      document.getElementById("node-close")?.click();
  };
}

export function exportResult(name: string, data: unknown) {
  const value = JSON.stringify(data, null, 2);
  const panel = openDialog(
    "保存结果",
    `<p>仅包含本次分析结果。请核对内容后再分享。</p>
    <textarea readonly aria-label="JSON 结果" rows="10" class="mono">${esc(value)}</textarea>
    <div class="btn-row"><button id="copy-result" class="btn">选择文本</button><a id="save-result" class="btn primary" download="${esc(name)}.json">下载 JSON</a></div>`,
  );
  const url = URL.createObjectURL(new Blob([value], { type: "application/json" }));
  panel.querySelector<HTMLAnchorElement>("#save-result")!.href = url;
  panel.addEventListener("close", () => URL.revokeObjectURL(url), { once: true });
  panel.querySelector("#copy-result")!.addEventListener("click", () => {
    panel.querySelector("textarea")!.select();
    showToast("已选中，可按 ⌘C 或 Ctrl+C 复制。");
  });
}
