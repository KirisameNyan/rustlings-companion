大肥鱼做的

# Rustlings Companion

在 VS Code 里把 [rustlings](https://github.com/rust-lang/rustlings) 用得舒服一点：进度树、保存即运行、提示、重置、下一题，全都不用离开编辑器。

An opinionated VS Code companion for rustlings: exercise tree with progress, run-on-save, hints, reset, next-exercise — without leaving the editor.

## 功能 / Features

- **练习树**：侧边栏按章节列出全部练习，`已完成 / 当前 / 待做` 一眼可见，章节标题直接显示 `3/7` 进度。
- **状态栏进度**：`12/94`，点一下弹出全部可用操作。
- **保存即运行**：保存练习文件后自动执行 `rustlings run <name>`（可关闭），结果写进 **Rustlings** 输出面板。
- **编译错误进 Problems**：跑失败的 `error[E0382]` 之类会被解析成诊断，直接在编辑器里标红。
- **提示面板**：`rustlings hint` 的输出渲染成 Markdown 面板，带「运行 / 刷新提示 / 下一题」按钮。
- **重置 / 下一题 / 检查全部**：常用动作都在命令面板、树视图右键、状态栏菜单里。
- **CodeLens**：练习文件顶部常驻 `运行 / 提示 / 重置`。
- **中英双语**：跟随 VS Code 显示语言（`package.nls` + `l10n` bundle）。

## 使用 / Getting started

1. 安装：`code --install-extension rustlings-companion-0.1.0.vsix`
2. 第一次启动时插件会让你**选择练习目录**（包含 `exercises/` 与 `Cargo.toml` 的那一层），也可以随时执行 **Rustlings: 选择练习目录**。
3. 点侧边栏的 Rustlings 图标，或者点状态栏的 `x/y` 开始。

选中的目录会记在 `globalState` 里；也可以用设置 `rustlings.workspacePath` 固定下来（适合写进工作区设置）。

## 设置 / Settings

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| `rustlings.workspacePath` | `""` | 练习仓库路径，留空则自动探测 / 记住上次选择 |
| `rustlings.binaryPath` | `rustlings` | `rustlings` 可执行文件（PATH 或绝对路径） |
| `rustlings.runOnSave` | `true` | 保存练习文件时自动运行 |
| `rustlings.autoOpenNext` | `false` | 解决后自动打开下一题 |
| `rustlings.showDoneExercises` | `true` | 树里显示已完成练习 |
| `rustlings.showCodeLens` | `true` | 显示 CodeLens |

## 命令 / Commands

| 命令 | 入口 |
| --- | --- |
| `Rustlings: 运行当前练习` | 命令面板 / 树标题栏 / 状态栏菜单 |
| `Rustlings: 运行本文件对应的练习` | 编辑器右键 |
| `Rustlings: 显示提示` | 树右键 / CodeLens / 状态栏菜单 |
| `Rustlings: 重置练习` | 树右键 / CodeLens |
| `Rustlings: 打开下一个待做练习` | 树标题栏 |
| `Rustlings: 检查全部练习` | 集成终端里跑 `rustlings check-all` |
| `Rustlings: 初始化练习（rustlings init）` | 新建练习仓库 |
| `Rustlings: 显示菜单` | 点击状态栏 |

## 实现说明 / How it works

插件不自带 Rust 逻辑，所有动作都转成对 `rustlings` CLI 的调用：

- 进度来自仓库根目录的 `.rustlings-state.txt`（rustlings 6 的格式：第一个条目是指针 = 下一个要跑的练习，其后每行一个已解决练习）。
- 练习清单来自扫描 `exercises/<章节>/<名字>.rs`，按自然序排序（`functions2` 在 `functions10` 前面）。
- `rustlings run` 的退出码 0/1 决定成功或失败；输出去掉 ANSI 颜色后再解析。

纯 JavaScript，零运行时依赖，没有编译步骤。

## 开发 / Development

```bash
npm run smoke     # 用 mock 的 vscode API 跑一遍真实 rustlings（无需图形界面）
npm run package   # 生成 rustlings-companion-<version>.vsix
```

`test/smoke.js` 会把 `~/rustlings` 复制到临时目录，然后在副本上跑「树 / CodeLens / 运行 / 诊断 / 保存触发 / 提示 / 重置」全流程，不会动到真实进度。
