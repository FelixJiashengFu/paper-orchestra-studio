# 下载与安装 PaperOrchestra Studio

桌面端 0.6.0 可以独立新建、编辑、预览和恢复本地材料。安装 1.9.0 Python 后端可运行完整的模型预检、填写单解析和论文生成。编译 PDF 还需要 TeX。

[已发布的安装包](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/latest) · [1.7 写作指南](WRITING_1.7.md) · [English guide](WRITING_1.7.en.md)

正式版与本地构建均可按下表区分文件。升级前建议关闭 Studio 并备份数据库、素材和运行目录。桌面端 0.4.0 及更早版本的确认框不会等待回答，请尽快升级。

| 文件 | 用途 |
| --- | --- |
| `PaperOrchestra-Studio_<版本>_x64-setup.exe` | Windows 10/11 桌面应用安装程序 |
| `PaperOrchestra-Studio_<版本>_universal.dmg` | macOS 11+ 桌面应用（Intel 与 Apple 芯片通用） |
| `PaperOrchestra-Backend-<版本>.zip` | Python 后端与安装脚本（生成论文时需要） |
| `paper-orchestra-studio-<版本>-<平台>.zip` | 可选：智能体平台插件，`<平台>` 为 `claude-code` / `antigravity` / `codex` / `qoder` / `workbuddy` / `muse` / `dsh`，装法见 [plugins/README.md](../plugins/README.md) |
| `paper-orchestra-studio-<版本>.mcpb` | 可选：Claude Desktop 一键扩展 |
| `PaperOrchestra-LiveWorkbench-<版本>.zip` | 可选：浏览器里的实时论文工作台 |
| `paper-orchestra-studio-<版本>.plugin` | 可选的 Claude Cowork 插件，与同版 Claude Code 主插件对应 |
| `paper-orchestra-pane-<版本>.zip` | Claude Code 独立侧栏，需要主插件 |
| `PaperOrchestra-Writing-Examples-<版本>.zip` | 可离线使用的荧光光谱虚构示例 |
| `SHA256SUMS.txt` | 文件校验值 |

v1.9.0 发布中的桌面应用版本为 `0.6.0`。安装程序名以桌面版本为准，后端、浏览器工作台和插件包随仓库版本更新。[v1.9.0 下载](https://github.com/FelixJiashengFu/paper-orchestra-studio/releases/tag/v1.9.0)

升级到 v1.9.0 时请更新整个插件目录或重新安装对应插件包，保留同目录的所有 Python 模块。PDF 定位复用后端环境中的 PyMuPDF 或 pypdf。Vale、bibtex-tidy、latexindent 和 arxiv-latex-cleaner 按需安装。[开源工具与技能说明](https://github.com/FelixJiashengFu/paper-orchestra-studio/blob/v1.9.0/docs/OPEN_SOURCE_TOOLS.md)

## 准备工作

- **Python 3.11 或更新版本**
  - Windows：<https://www.python.org/downloads/>，安装时勾选 “Add python.exe to PATH”；或在 PowerShell 运行 `winget install Python.Python.3.12`
  - macOS：`brew install python@3.12`，或从 python.org 下载
- **TeX 发行版**（编译 PDF 用，不装也能打开 Studio，但出不了 PDF）
  - Windows：MiKTeX（`winget install MiKTeX.MiKTeX`），另装 Perl 供 latexmk 使用（`winget install StrawberryPerl.StrawberryPerl`）；或 TeX Live
  - macOS：MacTeX（`brew install --cask mactex-no-gui`）或 BasicTeX
- **模型入口**可以使用模型 API Key、本地 Ollama，或已在本机登录的官方命令行订阅。[订阅模式](SUBSCRIPTION.md)

## 第 1 步：安装 Python 后端（仅本地写作可跳过）

1. 下载 `PaperOrchestra-Backend-<版本>.zip` 并解压。
2. 运行安装脚本：
   - **Windows**：在解压出的 `PaperOrchestra-Backend` 文件夹空白处按住 Shift 右键 →「在此处打开 PowerShell 窗口」，运行
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1
     ```
   - **macOS / Linux**：在终端进入该文件夹，运行
     ```bash
     bash setup-backend.sh
     ```
3. 脚本会把后端装到 `用户目录/paper-orchestra`，创建独立的 `.venv` 环境并安装依赖，最后检查 TeX。看到 `Backend ready.` 即完成，解压的文件夹可以删掉。

想装到别处：Windows 加 `-Target D:\paper-orchestra`，macOS 加 `--target ~/somewhere`（之后要在 Studio 设置里填这个路径）。
以后升级后端：下载新版 zip 再运行一次脚本即可，`.venv`、`.env` 和 API Key 设置都会保留。

## 第 2 步：安装桌面应用

### Windows

1. 双击 `PaperOrchestra-Studio_<版本>_x64-setup.exe`。
2. 此版本没有 Windows 代码签名。运行前请确认来源并核对同一发布页上的 SHA-256 校验值。
3. 默认装在 `%LOCALAPPDATA%\PaperOrchestra Studio`，不需要管理员权限。缺 WebView2 时安装程序会自动下载。

### macOS

1. 打开 `.dmg`，把 PaperOrchestra Studio 拖进「应用程序」。
2. 此版本未经过 Apple 公证。若系统拦截，请先核对下载来源和 SHA-256 校验值。若文件损坏或校验不符，请重新下载。

## 第 3 步：首次配置

1. 打开 Studio，点左侧的「环境与算力」。
2. 在「本地环境」核对 **PaperOrchestra 仓库目录**和 **Python 解释器**。若曾用过其他版本或保留了桌面的 `PaperOrchestra_源码` 文件夹，自动检测可能指向旧后端。请对照安装脚本打印的两个路径并保存。新版后端目录里应有 `tools/check_writing.py`。
3. 在「环境与算力 → 模型服务」选择本机已登录的订阅工具、API 平台或本地模型，保存后回到工作台。旧桌面版可以在后端 `.env` 中配置订阅。[订阅配置](SUBSCRIPTION.md)
4. 选择模板并填写材料。新版点「检查并生成」，核对实际写作要求和记忆内容，再点「开始生成」。

## 常见问题

- **脚本提示找不到 Python**：装好 Python 后重新打开 PowerShell / 终端再运行；也可以用 `-Python C:\path\to\python.exe`（macOS 用 `--python /path/to/python3`）指定。
- **pip 安装失败**：多半是网络问题。国内网络可先设置镜像再重跑脚本：`pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple`。
- **PDF 编译失败、中文乱码**：确认 `xelatex` 能在终端里运行；含中文的稿件会自动改用 XeLaTeX 编译。
- **Python 后端启动很慢**：后端装在移动硬盘上时，首次加载 NumPy/Pandas 可能要一分多钟，属正常现象。

---

## English quick guide

1. For local drafting only, start at step 3. For generation install Python 3.11+ and a TeX distribution (MiKTeX/TeX Live on Windows, MacTeX on macOS).
2. Download `PaperOrchestra-Backend-<version>.zip`, unzip it, and run `setup-backend.ps1` (Windows: `powershell -ExecutionPolicy Bypass -File .\setup-backend.ps1`) or `bash setup-backend.sh` (macOS/Linux). It installs the backend to `~/paper-orchestra` with its own `.venv`.
3. Install the desktop app: use the unsigned `-setup.exe` on Windows or the unnotarized universal `.dmg` on macOS. Confirm the download source and verify SHA-256 before installing.
4. Open Studio → 环境与算力 (Environment). Verify both paths against the setup script output. Prior settings or an older desktop source bundle may point Studio to a previous backend. Backends from 1.7 on contain `tools/check_writing.py`. Configure model API keys or a local model on the same page, or enable a signed-in CLI subscription in the backend’s `.env`. [Subscription setup](SUBSCRIPTION.md#english-summary)
