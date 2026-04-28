<div align="center">

# Remote Codex

**通过 Telegram 远程驱动本机 Codex 工作区的 Node.js CLI。**

[![Node.js >=18](https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-3178c6?logo=typescript&logoColor=white)](tsconfig.json)
[![Telegram](https://img.shields.io/badge/Telegram-bot-26a5e4?logo=telegram&logoColor=white)](README.zh-CN.md#telegram-命令)
[![License: Commercial Attribution](https://img.shields.io/badge/license-Commercial%20Attribution-blue.svg)](LICENSE)
[![Local CLI](https://img.shields.io/badge/local-CLI-111827)](package.json)

[English](README.md) · [中文文档](README.zh-CN.md) · [仓库介绍](#仓库介绍) · [快速开始](#快速开始) · [安全边界](#安全边界)

</div>

Remote Codex 不是 macOS 菜单栏应用，而是一个本地优先的命令行工具。你可以从这个仓库安装它，并使用 `remote-codex` 命令。

它的核心链路很明确：Telegram 发送任务，这台 Mac 在授权工作区里本地运行 Codex，然后把进度、文件、审批和最终结果回传到 Telegram。

![Remote Codex overview](docs/assets/overview.svg)

---

## 仓库介绍

Remote Codex 面向一个很具体的使用场景：你有一台可信任的 Mac 正在运行 Codex，希望离开电脑时仍能通过 Telegram 发起、查看、审批和接收开发任务，而真正的代码执行仍然发生在你自己的本机工作区里。

这个仓库包含完整的 Node.js CLI 项目，而不是桌面应用壳。源码使用 TypeScript，构建产物输出到 `dist/`，公开命令是 `remote-codex`。

### 适合谁

- 想在外出时远程驱动自己 Mac 上 Codex 任务的开发者。
- 希望用 Telegram 作为个人自动化入口的独立开发者。
- 需要明确工作区白名单、chat/user 白名单和 fail-closed 审批边界的用户。
- 希望使用一个有版本、有结构的 CLI，而不是维护一段本地脚本的人。

### 它不是什么

- 不是公开的多人 SaaS 服务。
- 不是通用远程 shell。
- 不是 macOS 菜单栏应用。
- 不会绕过 Codex 沙箱，也不会通过 Telegram 永久批准命令。

### 核心工作流

1. 安装 CLI 并运行 `remote-codex init`。
2. 前台运行 bot，或安装为 macOS LaunchAgent 后台服务。
3. 在 Telegram 发送 `/id`，把 chat id 加入授权白名单。
4. 把本地项目目录登记为工作区。
5. 在 Telegram 发送 `/codex <任务>` 或 `/continue <任务>`。
6. 在 Telegram 接收进度、审批按钮、文件和最终 Codex 回复。

### 仓库结构

```text
src/                  TypeScript 源码模块
src/cli/              CLI 参数解析、usage 文案和运行时装配
src/approvals/        审批格式化、callback data 解析和 pending approval 类型
src/bot/              Telegram 帮助文案、工作区命令解析和消息构建
src/config/           配置解析、IO、校验、init wizard 和诊断辅助
src/config-command/   配置 CLI 可编辑 key schema、摘要格式和嵌套写入
src/telegram/         Telegram client、消息解析、HTTP 传输和代理支持
src/codex/            Codex app-server runner、exec fallback 和 JSON-RPC client
src/jobs/             文件传输和 Telegram 流式预览辅助
src/service/          launchd plist 生成辅助
src/workspaces/       工作区 mutation、格式化和 CLI usage 辅助
dist/                 npm run build 生成的构建产物
test/                 按领域拆分的 Node test runner 测试
docs/assets/          GitHub README 使用的图片和示意图
.github/              CI workflow、issue 模板和 pull request 模板
config.example.json   最小配置示例
README.md             默认英文文档
README.zh-CN.md       中文文档
SECURITY.md           安全模型和报告方式
```

核心源码模块：

```text
cli              命令入口和参数解析
cli/             参数解析器、usage 文案和运行时对象装配
config           配置读取、写入、校验、init wizard
config/          按解析、IO、运行时校验和 init wizard 拆分的配置内部模块
config-command   config CLI 命令流程
config-command/  可编辑配置 key schema、摘要和嵌套对象辅助
telegram/        Telegram API、polling、消息解析、代理传输
bot              Telegram 命令路由
bot/             Telegram 帮助文案和工作区命令消息辅助
codex/           Codex app-server runner、JSON-RPC client 和 exec fallback
jobs             队列、状态、取消、模拟运行、上传
jobs/            文件传输和流式输出预览辅助
approvals        Telegram 一次性审批
approvals/       审批请求格式、callback key 和 pending approval 类型
security         工作区路径和审批安全边界
state            chat 工作区和 thread state
service          macOS launchd 管理
service/         launchd plist 模板和 XML 转义
workspaces       工作区 CLI 管理
workspaces/      工作区 mutation 规则、列表格式和 usage 辅助
doctor/logs      诊断和日志查看
```

测试也已经按领域拆分，例如 `test/config.test.js`、`test/telegram.test.js`、`test/security.test.js`、`test/service.test.js` 和 `test/bot.test.js`。

### 当前状态

Remote Codex 已经适合个人 beta 自用。Telegram 到 Codex 的核心链路、工作区白名单、文件传输、审批、macOS 后台服务、中英文文档和本地构建流程都已经实现并通过测试。长期运行前，建议在目标 Mac 上用真实 Telegram bot 完整跑一遍手工验收流程。

## 这是什么

Remote Codex 是一个运行在你自己电脑上的 Node.js CLI。它把授权过的 Telegram 会话连接到本机 Codex 工作区，让你可以在 Telegram 里发任务，本机启动 Codex 执行，然后把结果回传到 Telegram。

默认执行器使用 Codex `app-server`，所以远程任务会创建真实的 Codex App 线程，并返回 `codex://threads/<thread-id>` 深链。也保留 `codex exec` 作为不需要 Telegram 审批时的 fallback。

## 现在能实现什么

- 通过 Telegram 向本机 Codex 发送任务。
- 支持 `/codex` 新建任务，`/continue` 续接当前 chat + workspace 的最近线程。
- 支持多个本地工作区，并用白名单限制 Telegram 能访问的路径。
- 支持 CLI 创建、登记、删除、设置默认工作区。
- 支持 Telegram 内切换当前工作区。
- 支持任务队列、状态查询和取消当前任务。
- 支持 Telegram 准流式预览 Codex 输出，并在结束后回传最终结果。
- 支持 `/upload <path>` 把当前工作区里的文件上传到 Telegram。
- 支持直接把 Telegram 文档或图片保存到当前工作区，并可通过 caption 自动触发 Codex 处理。
- 支持 Codex 权限请求通过 Telegram 按钮做一次性审批。
- 支持本地 `simulate` 模式，不接 Telegram 也可以测试 Codex 链路。
- 支持 `doctor`、`config`、`logs` 等排障命令。
- 支持 macOS launchd 后台服务安装、启动、停止、重启和状态查看。
- 支持类型检查、本地构建和诊断命令，方便提交前确认状态。

### 产品截图

| 上传工作区文件 | Telegram `/help` |
| --- | --- |
| ![Remote Codex upload example](docs/assets/telegram-upload.svg) | ![Remote Codex help example](docs/assets/telegram-help.svg) |

### 需要准备什么

- Node.js 18 或更高版本。
- 一台运行 Codex 的 Mac。
- Codex App 或可执行的 `codex` CLI。
- 一个 Telegram bot token。
- 至少一个你愿意授权给 Telegram 使用的本地项目目录。

### 安装

从本地仓库安装：

```bash
npm install
npm run build
npm install -g .
remote-codex --help
```

开发时也可以不做全局链接，直接运行构建产物：

```bash
node dist/cli.js --help
```

### 快速开始

1. 用 BotFather 创建 Telegram bot，拿到 bot token。
2. 初始化基础配置。第一步会选择语言，目前支持 `zh` 和 `en`，默认是英文：

```bash
remote-codex init
```

如果还不知道 Telegram chat id，`Allowed Telegram chat ids` 直接回车留空。服务需要 bot token 和本地配置才能启动，所以顺序不是“先完整授权再启动”，而是“先初始化最小配置，再启动服务拿 chat id，最后补授权”。

3. 检查 bot token、代理和本地配置：

```bash
remote-codex doctor
remote-codex config show
remote-codex config validate
remote-codex telegram-test
```

4. 启动服务来获取 chat id。前台调试可以用：

```bash
remote-codex run
```

长期使用推荐安装为 macOS 后台服务：

```bash
remote-codex service install
remote-codex service start
remote-codex service status
```

当 `telegram.allowedChatIds` 为空时，bot 只会回答 `/id`，不会执行 Codex 任务。在 Telegram 里发送：

```text
/id
```

5. 把返回的 chat id 写入配置，然后重启服务：

```bash
remote-codex config add telegram.allowedChatIds 123456789
remote-codex service restart
```

![Remote Codex quickstart](docs/assets/quickstart.svg)

### 模拟一次完整使用

假设你有一个项目目录：

```text
/Users/you/projects/api
```

先把它加入工作区白名单：

```bash
remote-codex workspaces add api /Users/you/projects/api
remote-codex workspaces set-default api
remote-codex config validate
```

启动服务：

```bash
remote-codex service install
remote-codex service start
remote-codex service status
```

然后在 Telegram 里发送：

```text
/workspace api
/codex 看一下测试为什么失败，并修复它
/status
/upload README.md
[send report.pdf with caption: 总结这个文档并列出待办]
```

Remote Codex 会在你的 Mac 上本地启动 Codex，把进度和最终结果发回 Telegram。如果使用 `app-server`，还会返回可在 Codex App 打开的 `codex://threads/<thread-id>` 链接。

### 默认文件位置

```text
~/.remote-codex/config.json
~/.remote-codex/state.json
~/.remote-codex/logs/out.log
~/.remote-codex/logs/err.log
```

可以用 `--config` 或环境变量覆盖配置路径：

```bash
remote-codex doctor --config ~/remote-codex-dev.json
REMOTE_CODEX_CONFIG=~/remote-codex-dev.json remote-codex run
```

使用自定义配置路径时，这个 profile 的默认 `state.json`、`logs/` 和 launchd label 会跟随配置文件所在目录隔离。默认 profile 仍然使用 `~/.remote-codex`。

### CLI 命令

```text
remote-codex init
remote-codex run
remote-codex doctor
remote-codex config [show|path|validate]
remote-codex config get <key>
remote-codex config set <key> <value>
remote-codex config add <key> <value>
remote-codex config remove <key> <value>
remote-codex logs [paths|out|err|all] [--tail N]
remote-codex telegram-test
remote-codex workspaces
remote-codex workspaces add <alias> <path>
remote-codex workspaces create <alias> <path>
remote-codex workspaces remove <alias>
remote-codex workspaces set-default <alias>
remote-codex simulate [--workspace alias] [--continue] "prompt"
remote-codex service install|uninstall|start|stop|restart|status
```

旧版脚本里的 flag 仍然兼容：`--init`、`--doctor`、`--telegram-test`、`--simulate`、`--list-workspaces`。

### Telegram 命令

![Remote Codex Telegram help example](docs/assets/telegram-help.svg)

```text
/id                         获取 chat id 和 user id
/help                       查看帮助
/codex <任务>               新建 Codex 任务
/continue <任务>            续接当前 chat + workspace 的最近线程
/workspaces                 查看可切换工作区
/workspace <alias>          切换当前 Telegram 会话的工作区
/workspaces add <alias> <path>
                            可选：从 Telegram 加入已有工作区
/workspaces create <alias> <path>
                            可选：从 Telegram 创建新工作区
/where                      查看当前工作区
/status                     查看当前任务和队列
/cancel                     停止当前任务
/upload <path>              上传当前工作区里的文件到 Telegram
直接发送 document/photo     保存 Telegram 文档或图片到当前工作区
/approval                   查看审批策略
```

默认情况下，创建或加入工作区需要在运行 Remote Codex 的电脑上执行 CLI 命令，例如 `remote-codex workspaces create api /Users/you/projects/api` 或 `remote-codex workspaces add api /Users/you/projects/api`。如果你信任授权会话，也可以设置 `telegram.allowWorkspaceManagement=true`，让 Telegram 使用 `/workspaces add` 和 `/workspaces create` 添加工作区。

授权后，直接发送普通文本也会作为新的 Codex 任务处理。

直接发送文档或图片时，文件会保存到当前工作区的 `remote-codex-inbox/`。如果发送文件时带 caption，例如“总结这个文档”，Remote Codex 会保存文件后自动把任务交给 Codex。

### 配置示例

最小配置：

```json
{
  "language": "zh",
  "telegram": {
    "botToken": "123456:replace-me",
    "allowedChatIds": ["123456789"],
    "allowedUserIds": [],
    "allowWorkspaceManagement": false
  },
  "codex": {
    "workdir": "/absolute/path/to/default-workspace",
    "projects": {
      "test": "/absolute/path/to/test-workspace"
    },
    "defaultProject": "default",
    "approvalPolicy": "never"
  }
}
```

常用配置项：

| JSON path | 默认值 | 说明 |
| --- | --- | --- |
| `language` | `en` | Telegram bot 和初始化提示语言，只支持 `zh` 或 `en` |
| `telegram.botToken` | 空 | BotFather 生成的 token |
| `telegram.allowedChatIds` | `[]` | 允许触发任务的 Telegram chat id |
| `telegram.allowedUserIds` | `[]` | 可选用户白名单，群聊中建议配置 |
| `telegram.allowWorkspaceManagement` | `false` | 是否允许授权 Telegram 会话添加或创建工作区 |
| `telegram.proxy.url` | 空 | 支持 `http://`、`https://`、`socks5://`、`socks5h://` 或裸端口如 `7890` |
| `telegram.proxy.tlsRejectUnauthorized` | `true` | 只有信任本地 MITM 代理时才建议设为 `false` |
| `telegram.stream` | `true` | 是否在 Telegram 中更新输出预览 |
| `telegram.streamIntervalMs` | `3000` | 输出预览最小更新间隔 |
| `telegram.maxUploadBytes` | `47185920` | `/upload` 单文件上限，默认 45 MiB |
| `codex.workdir` | 当前目录 | 默认工作区，对应保留 alias `default` |
| `codex.projects` | `{}` | 额外工作区白名单 |
| `codex.defaultProject` | `default` | 默认工作区 alias |
| `codex.statePath` | 跟随配置文件目录 | chat 工作区和线程状态 |
| `codex.bin` | Codex App CLI 或 `codex` | Codex 可执行文件 |
| `codex.executor` | `app-server` | `app-server` 或 `exec`；Telegram 审批要求 `app-server` |
| `codex.approvalPolicy` | `never` | `never`、`on-request`、`on-failure` 或 `untrusted`；`exec` 只支持 `never` |
| `codex.approvalTimeoutMs` | `600000` | Telegram 审批超时，毫秒 |
| `codex.sandbox` | `workspace-write` | 只允许 `read-only` 或 `workspace-write` |
| `codex.model` | 空 | 使用 Codex 默认模型，或指定模型 |
| `codex.maxRunMs` | `1800000` | 单个任务最长运行时间 |
| `codex.maxPromptChars` | `12000` | 单条远程 prompt 最大字符数 |

### 配置管理

常用配置可以直接通过 CLI 修改，不需要手动编辑 JSON：

```bash
remote-codex config set language zh
remote-codex config set telegram.botToken 123456:replace-me
remote-codex config add telegram.allowedChatIds 123456789
remote-codex config add telegram.allowedUserIds 987654321
remote-codex config set telegram.allowWorkspaceManagement true
remote-codex config set codex.approvalPolicy on-request
remote-codex config set codex.sandbox workspace-write
remote-codex config get codex.approvalPolicy
remote-codex config validate
```

`config show` 会脱敏显示 token，不会把 Telegram token 打印出来。

### 工作区管理

![Workspace management simulation](docs/assets/workspaces.svg)

工作区是安全白名单。Telegram 用户只能切换到已配置的目录。

```bash
remote-codex workspaces
remote-codex workspaces add myapp /Users/you/projects/myapp
remote-codex workspaces create scratch /Users/you/projects/scratch
remote-codex workspaces set-default myapp
remote-codex workspaces remove scratch
remote-codex config validate
```

如果希望授权 Telegram 会话也能添加工作区：

```bash
remote-codex config set telegram.allowWorkspaceManagement true
remote-codex service restart
```

开启后 Telegram 可用：

```text
/workspaces add api /Users/you/projects/api
/workspaces create scratch /Users/you/projects/scratch
```

- `add` 登记一个已经存在的目录。
- `create` 创建目录并登记。
- `set-default` 设置默认工作区。
- `remove` 删除工作区 alias。如果删除的是当前默认工作区，会自动回到 `default`。
- `default` alias 保留给 `codex.workdir`，不能作为普通项目添加或删除。

### 审批

![Approval and upload safety](docs/assets/approval-upload.svg)

默认审批策略是：

```json
{
  "codex": {
    "approvalPolicy": "never"
  }
}
```

如果希望 Codex 请求命令执行、文件修改或额外权限时，通过 Telegram 按钮允许或拒绝：

```json
{
  "codex": {
    "approvalPolicy": "on-request"
  }
}
```

审批是一次性的，并且要求使用 `app-server` executor。Remote Codex 不会通过 Telegram 按钮接受永久规则、整场会话授权或全局网络放行。审批超时会自动拒绝；如果 Telegram 审批消息发送失败，也会自动拒绝。

### 文件传输

![Remote Codex upload example](docs/assets/telegram-upload.svg)

Telegram 里可以使用：

```text
/upload README.md
/upload docs/report.pdf
```

这表示“把当前工作区里的文件上传到 Telegram”。

也可以反过来，直接把文件发给 Telegram bot：

```text
[send report.pdf]
[send screenshot.png with caption: 看看这个报错]
```

这表示“把 Telegram 文件保存到当前工作区的 `remote-codex-inbox/`”。如果带 caption，会自动生成 Codex 任务。

安全限制：

- 只能上传当前工作区内的普通文件。
- 会解析真实路径，拒绝 `../` 逃逸。
- 会拒绝指向工作区外部的软链接。
- 接收 Telegram 文件时也只会保存到当前工作区内。
- 会检查 `telegram.maxUploadBytes` 单文件大小上限。

### 本地模拟

不接 Telegram 也可以验证链路：

```bash
remote-codex simulate "请只回复一句 ok"
remote-codex simulate --workspace test "检查这个项目"
remote-codex simulate --workspace test --continue "继续刚才的任务"
```

### macOS 后台服务

`service install` 需要先完成 `remote-codex init` 并配置 bot token；`service stop/status/uninstall` 即使配置文件损坏或被删除，也会尽量工作，方便清理后台服务。

```bash
remote-codex service install
remote-codex service start
remote-codex service status
remote-codex service restart
remote-codex service stop
remote-codex service uninstall
```

LaunchAgent 会运行：

```text
node <realpath dist/cli.js> run --config ~/.remote-codex/config.json
```

`service uninstall` 会先停止 LaunchAgent，再删除 `~/Library/LaunchAgents/local.remote-codex.plist`。它不会删除 `~/.remote-codex/config.json`、state 或日志，避免误删你的配置。

如果使用 `--config <path>`，LaunchAgent label 和 plist 文件名会包含该配置路径的稳定 hash，因此不同 profile 不会互相覆盖。

排障常用命令：

```bash
remote-codex config path
remote-codex config show
remote-codex logs out --tail 120
remote-codex logs err --tail 120
remote-codex doctor
```

### 安全边界

- 只允许 `telegram.allowedChatIds` 中的 chat 触发任务。
- 群聊中可以用 `telegram.allowedUserIds` 进一步限制具体用户。
- 只允许访问配置中的工作区。
- `telegram.allowWorkspaceManagement` 默认关闭；开启后授权 Telegram 会话可以把本机路径加入工作区白名单。
- 拒绝 `danger-full-access`。
- 远程文本会作为 prompt 传给 Codex，桥接器不会把它直接当 shell 执行。
- Codex 子进程默认只接收收敛后的环境变量；`*_TOKEN`、`*_KEY`、`*_SECRET` 和 proxy 变量等常见敏感项会被剥离，除非你通过 `REMOTE_CODEX_CODEX_ENV_ALLOWLIST` 显式允许。
- `/upload` 只能上传当前工作区内真实文件。
- 接收 Telegram 文件时会在写入前后重新检查 inbox 目录，目录替换和软链接竞态会 fail closed。
- Telegram 审批只允许单次请求，fail closed。
- `config.json` 和 `state.json` 读写时会强制收紧为私有 `0600` 权限。
- 不要提交 `~/.remote-codex/config.json`、Telegram token、日志或本地 state。

### 开发

```bash
npm install
npm run build
npm test
node dist/cli.js doctor
node dist/cli.js config validate
node dist/cli.js workspaces
```

源码模块地图见 [仓库结构](#仓库结构)。
GitHub Actions 会在推送到 `main` 和 pull request 时运行 `npm ci` 与 `npm test`。

### 提交前检查

推送到 GitHub 前：

```bash
npm test
git diff --check
git status --short
```

## License

Remote Codex 使用 **Remote Codex Commercial Attribution License**。

允许商用、修改和分发，但如果用于商业产品、商业服务、客户项目、托管服务或其他营利场景，需要注明项目 **Remote Codex**、作者 **PercivalLin**，并在支持 GitHub mention 的平台上标注 **@PercivalLin**。
