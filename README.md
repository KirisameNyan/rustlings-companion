大肥鱼做的

# Rustlings Companion

> 在 VS Code 里刷 [rustlings](https://github.com/rust-lang/rustlings)：进度树、保存即跑、提示与重置，全都不离开编辑器。

`VS Code ≥ 1.85` · `rustlings 6.x（在 6.5.0 上验证）` · `零运行时依赖` · `MIT`

插件不重新实现任何 Rust 逻辑。它把每个 UI 动作用翻译成对 `rustlings` CLI 的一次调用，再把 CLI 的进度与输出翻译回 VS Code 的元素（树、状态栏、诊断、面板）。所以 rustlings 怎么判对错，插件就怎么判对错。

<img src="docs/tree.png" width="260" alt="Rustlings 练习树：章节进度、当前练习、待做练习" />

## 功能

| 功能 | 说明 |
| --- | --- |
| **练习树** | 侧边栏按章节列出全部练习，章节标题带进度 `3/7`；`✓ 已完成`、`▶ 当前`、`○ 待做` 三态图标；当前练习所在章节自动展开 |
| **状态栏进度** | `🎓 12/94`；点一下弹出完整操作菜单；运行时转圈、失败变红、通过后短暂显示练习名 |
| **保存即运行** | 保存 `exercises/` 下的 `.rs` 之后 250ms 自动跑 `rustlings run <练习名>`，结果写进 **Rustlings** 输出面板（可关） |
| **编译错误进 Problems** | 把 rustc 的 `error[E0382]: ... --> file:line:col` 解析成诊断，编辑器里直接标红，Problems 面板可见 |
| **提示面板** | `rustlings hint` 的输出渲染成 Markdown 侧边面板，带「运行 / 重新获取 / 下一题」按钮，不抢焦点 |
| **重置** | 二次确认后调 `rustlings reset`，并自动 revert 已打开的编辑器缓冲，避免看到旧内容 |
| **CodeLens** | 练习文件顶部常驻 `▶ 运行练习 / 💡 显示提示 / ↺ 重置练习` |
| **检查全部** | 在集成终端里跑 `rustlings check-all`（带进度条的原生体验），终端关闭后自动刷新进度 |
| **中英双语** | 命令标题跟 `package.nls*.json`，运行时文案跟 `l10n/bundle.l10n.zh-cn.json`，共 24 + 63 条，跟随 VS Code 显示语言 |

## 安装

前置条件：

1. 装了 rustlings CLI 且能直接用命令名调用：

   ```bash
   rustlings --version   # 例如 rustlings 6.5.0
   # 没装的话： cargo install rustlings
   ```

   不在 `PATH` 里也行，用设置 `rustlings.binaryPath` 指到绝对路径。
2. VS Code 1.85 以上（本仓库在 1.150 上验证）。

装插件（三选一）：

```bash
# A. 用仓库里现成的 vsix
code --install-extension rustlings-companion-0.1.0.vsix --force

# B. 自己打包再装
npm run package && code --install-extension rustlings-companion-0.1.0.vsix --force

# C. 开发模式：用 VS Code 打开本仓库，按 F5 启动扩展宿主
```

装完 **Developer: Reload Window**（新装的扩展要重载窗口才激活）。确认装上了：

```bash
code --list-extensions --show-versions | grep rustlings-companion
# neko.rustlings-companion@0.1.0
```

## 第一次使用

插件第一次启动会探测机器上的 rustlings 仓库（`~/.rustlings`、`~/rustlings`、`~/Projects/**` 等两层深度），弹窗让你挑一个：

- 选中的目录会记进 `globalState`，下次直接用；
- 想换仓库随时执行 **Rustlings: 选择练习目录**；
- 想让某个目录固定绑定这个工作区，就写设置 `rustlings.workspacePath`（写进 `.vscode/settings.json` 或用户设置都行）。

判定标准只有两条：目录下有 `exercises/`，同级有 `Cargo.toml`。选错目录是「进度不显示」最常见的原因。

## 界面元素

**练习树**（活动栏 Rustlings 图标）

```
▾ 01_variables        2/6      ← 章节 + 已解决/总数
    ✓ variables1                ← 已完成（绿勾）
    ▶ variables2   current      ← rustlings 的“下一个要跑的练习”
    ○ variables3                ← 待做
```

树标题栏有四个按钮：运行当前练习、打开下一题、刷新、显示/隐藏已完成。右键单个练习可以运行 / 显示提示 / 重新打开 / 重置。

**状态栏**：`🎓 0/94`。鼠标悬停显示当前练习，点击弹 QuickPick 菜单（运行、下一题、提示、重置、检查全部、刷新、显示/隐藏已完成、选择目录、`rustlings init`）。

**输出面板**：名为 `Rustlings` 的 channel，记录每次 `rustlings run` 的完整输出（已去 ANSI 颜色，点击路径仍可跳转）。手动运行时失败会自动展开；保存触发的运行则安静处理，只在状态栏提示。

**提示面板**：在编辑器右侧（`ViewColumn.Beside`）打开，`preserveFocus`，不会打断你的输入。

## 命令

| 命令标题 | ID | 入口 |
| --- | --- | --- |
| Rustlings: 运行当前练习 | `rustlings.runCurrent` | 命令面板 / 树标题栏 / 状态栏 |
| Rustlings: 运行本文件对应的练习 | `rustlings.runFile` | 编辑器右键 |
| Rustlings: 显示提示 | `rustlings.hint` | 树右键 / CodeLens / 编辑器右键 |
| Rustlings: 重置练习 | `rustlings.reset` | 树右键 / CodeLens |
| Rustlings: 打开下一个待做练习 | `rustlings.next` | 树标题栏 |
| Rustlings: 刷新练习列表 | `rustlings.refresh` | 树标题栏 |
| Rustlings: 选择练习目录 | `rustlings.selectWorkspace` | 树标题栏 / 状态栏 |
| Rustlings: 显示/隐藏已完成练习 | `rustlings.toggleShowDone` | 树标题栏 |
| Rustlings: 检查全部练习 | `rustlings.checkAll` | 集成终端 |
| Rustlings: 初始化练习（rustlings init） | `rustlings.initExercises` | 命令面板 |
| Rustlings: 显示菜单 | `rustlings.showMenu` | 状态栏点击 |

（另有 `rustlings.runExercise`、`rustlings.openExercise` 供树/CodeLens 内部调用，不出现在命令面板。）

想加快捷键就往 `keybindings.json` 里放：

```jsonc
[
  { "key": "alt+r", "command": "rustlings.runCurrent" },
  { "key": "alt+h", "command": "rustlings.hint" },
  { "key": "alt+n", "command": "rustlings.next" }
]
```

## 设置

| 设置 | 类型 | 默认 | 作用 |
| --- | --- | --- | --- |
| `rustlings.workspacePath` | string | `""` | 练习仓库路径（含 `exercises/` 与 `Cargo.toml`）。留空则自动探测并记住上次选择 |
| `rustlings.binaryPath` | string | `rustlings` | 要调用的可执行文件：`PATH` 里的命令名或绝对路径（不支持带参数） |
| `rustlings.runOnSave` | boolean | `true` | 保存练习文件时自动运行 |
| `rustlings.autoOpenNext` | boolean | `false` | 解决后自动打开下一题（关掉则改为弹通知里的按钮） |
| `rustlings.showDoneExercises` | boolean | `true` | 树里显示已完成练习 |
| `rustlings.showCodeLens` | boolean | `true` | 显示练习文件顶部的 CodeLens |

```jsonc
// .vscode/settings.json
{
  "rustlings.workspacePath": "/home/Neko/Projects/rustlings/rustlings",
  "rustlings.runOnSave": true,
  "rustlings.binaryPath": "/home/Neko/.cargo/bin/rustlings"
}
```

## 实现原理

插件做的事情就是「翻译」：

| UI 动作 | 实际执行的命令 |
| --- | --- |
| 运行某练习 | `rustlings run <name>`（cwd = 仓库根，`stdin` 给 `/dev/null`） |
| 显示提示 | `rustlings hint <name>` |
| 重置 | `rustlings reset <name>` |
| 检查全部 | 集成终端 `rustlings check-all` |
| 刷新进度 | 读 `.rustlings-state.txt` + 扫 `exercises/` |

### 进度从哪来

rustlings 6 没有输出 JSON 的接口，进度存在仓库根的 `.rustlings-state.txt`：

```
DON'T EDIT THIS FILE!

variables2

intro1
variables3
```

语义（用 `run` / `reset` 反复实验确认）：**第一个条目是「指针」= rustlings 下一次会跑的练习**，空行之后每行一个**已解决**练习。插件只读这个文件，写入永远由 rustlings 自己完成，所以不会把状态搞坏。文件不存在或只有表头时，视为零进度、当前练习 = 第一个待做。

### 练习清单

扫 `exercises/<章节>/<名字>.rs`：章节按名称自然序，练习按文件名自然序（`functions2` 排在 `functions10` 前面）。练习名 = 去掉 `.rs` 的文件名，同时也是 CLI 接受的 `NAME` 参数（CLI 不接受路径）。

### 成功与失败

`rustlings run` 的退出码：`0` 通过、`1` 失败。输出先去掉 ANSI 转义（含 OSC 8 超链接），再进输出面板。并发保护用递增序号：保存触发的多次运行只认最后一次结果。

### 诊断

失败时用两段正则把 rustc 输出变成 `Diagnostic`：

```
^(error|warning)(\[code\])?: 消息      ← 取消息首行
^\s*-->\s+文件:行:列                   ← 取位置
```

只有落在当前仓库 `exercises/` 下的文件才会挂诊断。`tests*` 这类 `cargo test` 失败（逻辑错误，没有 `-->` 行）不会进 Problems，只在输出面板里。每次运行前会清空上一轮诊断。

### 为什么不是常驻 watch

rustlings 6.5 已移除 `watch` / `lsp` 子命令，默认的 TUI watch 模式会独占终端并抢 stdin。插件采用「保存后跑一次 `rustlings run`」：效果等价，不占用终端；缓存命中时一次约 0.1s，只有第一次编译新练习要等几秒。如果要看 TUI，自己在终端跑 `rustlings` 即可，两者进度共享（同一个状态文件）。

### 本地化

静态文案（命令标题、设置说明、视图名）走 `package.nls.json` / `package.nls.zh-cn.json`；运行时文案（通知、状态栏、树标签、面板按钮）走 `vscode.l10n.t()` + `l10n/bundle.l10n.zh-cn.json`。中文缺一条就会回落英文，不会出现空白。

## 和别的工具怎么配合

- **rust-analyzer**：建议保持开启。它给类型推断、补全、内联提示；本插件只负责进度与 rustlings 交互，两者不冲突（本插件的诊断 `source` 是 `rustlings`，可与 RA 的诊断并存）。
- **别的 rustlings 扩展**（如 `drwilco.rustlings-helper`）：功能重叠（都会加侧边栏/命令/状态栏项），建议只留一个，避免两套状态栏和同名动作互相干扰。

## 已知限制

- 一次只维护一个 rustlings 仓库；多仓库用「选择练习目录」切换。
- 不是常驻进程：每次保存起一个 `rustlings run` 子进程（有缓存，开销小）。
- 诊断解析是启发式：多行错误消息只取首行，宏展开/多 span 的错误位置可能取到第一个 `-->`。
- 状态文件是 rustlings 的内部实现（非公开 API）。解析器对表头、空行、多余空白都做了容错，但上游若改格式需要跟进。
- 不读 `info.toml` 的 `test = true` 标记，一律按退出码判定。

## 常见问题

**树和状态栏都是 `0/94`，但我明明做过练习？**
选错目录了。进度只存在于**那个仓库**的 `.rustlings-state.txt` 里。用「选择练习目录」切到有进度的那个（比如你做的是 `~/Projects/rustlings/rustlings`，却选中了 `~/rustlings`）。

**保存后没有任何反应？**
依次检查：`rustlings.runOnSave` 是否为 `true`；保存的文件是否在选中仓库的 `exercises/` 下（`Cargo.toml`、`README` 之类不会触发）；`rustlings` 是否在 `PATH`（找不到时会弹带「打开设置」按钮的错误）。

**编译失败了，但编辑器里没有红线？**
只有带 `--> 文件:行:列` 的 rustc 诊断会变成 Problems。像 `tests1` 这种编译通过但 `<code>cargo test</code>` 失败（逻辑错误）的练习只在输出面板体现 —— 这跟 rustlings 自己的判定一致。

**提示面板是空的？**
该练习本身没有 hint（`rustlings hint <name>` 返回空），插件会提示「暂时没有提示」。

**装完没生效、命令面板里搜不到 Rustlings 命令？**
需要 **Developer: Reload Window**。仍不行就用 `code --list-extensions | grep rustlings-companion` 确认装到了你在用的那个 VS Code 实例。

**会不会动我的练习文件？**
运行和提示都是只读。只有「重置」会覆盖该练习文件，而且有二次确认；如果你在编辑器里开着它，插件会顺手 revert 缓冲，免得看到旧内容。

**远程开发 / WSL / 容器里能用吗？**
能。扩展在 manifest 里是 `workspace` kind，会跑到工作区那一侧，所以 `rustlings` 也需要在那一侧可用。

## 开发

纯 JavaScript、零运行时依赖、**没有编译步骤**，改完直接 F5（仓库里带 `.vscode/launch.json`）或重新打包。

```
rustlings-companion/
├── extension.js            # 激活、命令注册、状态栏、运行/重置/诊断、保存钩子
├── lib/
│   ├── cli.js              # spawn rustlings，合并 stdout/stderr，去 ANSI
│   ├── state.js            # 仓库识别、练习扫描、状态文件解析、候选目录探测
│   ├── tree.js             # 侧边栏树
│   ├── codelens.js         # 运行 / 提示 / 重置 CodeLens
│   ├── hint.js             # 提示面板（webview，自带 CSP nonce）
│   ├── markdown.js         # 极简 Markdown 渲染（围栏、标题、列表、行内样式）
│   └── util.js             # ANSI 正则、自然排序、路径包含判断
├── l10n/bundle.l10n.zh-cn.json
├── package.nls.json · package.nls.zh-cn.json
├── media/rustlings.svg
├── test/
│   ├── mock-vscode.js      # 假的 vscode API（够跑通扩展全部逻辑）
│   └── smoke.js            # 端到端 14 项检查
└── scripts/build-vsix.js   # 手搓 vsix（系统 zip，不依赖 vsce/网络）
```

```bash
npm run smoke     # 端到端自测：把 ~/rustlings 复制到临时目录，在副本上跑全流程
npm run package   # 生成 rustlings-companion-<version>.vsix
```

`npm run smoke` 覆盖：树结构、章节进度、CodeLens 数量与命令、真实 `rustlings run` 后进度落盘、失败时诊断生成、保存触发运行、提示面板内容、重置后状态回滚。**不会碰你真实仓库的进度**（全程在 `mktemp -d` 的副本里）。

调试小工具：环境变量 `RUSTLINGS_COMPANION_DEBUG_FOCUS=1` 会在激活后自动聚焦 Rustlings 视图，方便截图/脚本化验证。

## 更新日志

### 0.1.0

- 练习树（章节进度、三态图标、当前练习自动展开、可过滤已完成）
- 状态栏进度与 QuickPick 菜单
- 保存即运行 + Rustlings 输出面板 + rustc 诊断
- 提示面板、重置、下一题、`check-all`、`rustlings init`
- CodeLens、中英双语（24 + 63 条文案）
- 自带 mock `vscode` 的端到端测试与无依赖 vsix 打包

## English

A small, dependency-free VS Code companion for [rustlings](https://github.com/rust-lang/rustlings). It does not reimplement anything: every action is a `rustlings` CLI call, and every piece of state shown in the UI is read back from rustlings.

**Features** — exercise tree with per-section progress and solved/current/pending icons · status bar progress with an action menu · run-on-save (`rustlings run`) with an output channel · rustc errors parsed into Problems diagnostics · `rustlings hint` rendered in a Markdown side panel · reset with confirmation · `check-all` in the integrated terminal · code lenses · English + Chinese localization.

**Requirements** — VS Code ≥ 1.85 and the `rustlings` CLI on your `PATH` (or set `rustlings.binaryPath`). Verified against rustlings 6.5.0.

**Install** — `code --install-extension rustlings-companion-0.1.0.vsix` (or press F5 in this repo for development mode), then run *Developer: Reload Window*.

**First run** — the extension scans for rustlings workspaces (a directory with `exercises/` next to `Cargo.toml`) and asks you to pick one. Override with `rustlings.workspacePath`.

**Settings** — `rustlings.workspacePath`, `rustlings.binaryPath`, `rustlings.runOnSave` (default `true`), `rustlings.autoOpenNext`, `rustlings.showDoneExercises`, `rustlings.showCodeLens`.

**How it works** — progress is parsed from `.rustlings-state.txt` (first entry is rustlings' pointer to the next exercise, the following lines are solved exercises; the extension only reads it), exercises are discovered by scanning `exercises/<section>/*.rs`, success is decided by the CLI exit code, and failing compiler output is turned into diagnostics with a small regex pass.

**Development** — `npm run smoke` runs a 14-check end-to-end test against a throwaway copy of the exercises using a mock `vscode` module; `npm run package` builds the `.vsix` with `zip` only (no vsce, no network).

## License

[MIT](LICENSE)
