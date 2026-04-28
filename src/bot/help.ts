import type { Config } from "../types";

export function buildHelpMessage(config: Config): string {
  const lines = config.language === "en"
    ? [
        "Remote Codex commands:",
        "",
        "/id Get current chat id",
        "/codex <task> Start a new Codex task",
        "/continue <task> Continue the latest Codex thread",
        "/workspaces List switchable workspaces",
        "/workspace <alias> Switch this chat's workspace",
        config.allowTelegramWorkspaceManagement
          ? "/workspaces add <alias> <path> Add an existing workspace from Telegram"
          : "Add existing workspace: run remote-codex workspaces add <alias> <path> on this computer",
        config.allowTelegramWorkspaceManagement
          ? "/workspaces create <alias> <path> Create a new workspace from Telegram"
          : "Create workspace: run remote-codex workspaces create <alias> <path> on this computer",
        "/where Show current workspace",
        "/status Show current task",
        "/cancel Stop current task",
        "/upload <path> Send a workspace file to Telegram",
        "Send a document/photo directly: save it under remote-codex-inbox/",
        "Send a document/photo with a caption: save it, then ask Codex to process it",
        "/approval Show approval policy",
        "",
        "After authorization, plain text is also treated as a new Codex task.",
      ]
    : [
        "Remote Codex 可用命令：",
        "",
        "/id 获取当前 chat id",
        "/codex <任务> 新建一次 Codex 任务",
        "/continue <任务> 续接最近一次 Codex 会话",
        "/workspaces 查看可切换工作区",
        "/workspace <别名> 切换当前会话工作区",
        config.allowTelegramWorkspaceManagement
          ? "/workspaces add <别名> <路径> 从 Telegram 加入已有工作区"
          : "加入已有工作区：在这台电脑运行 remote-codex workspaces add <别名> <路径>",
        config.allowTelegramWorkspaceManagement
          ? "/workspaces create <别名> <路径> 从 Telegram 创建新工作区"
          : "创建新工作区：在这台电脑运行 remote-codex workspaces create <别名> <路径>",
        "/where 查看当前工作区",
        "/status 查看当前任务",
        "/cancel 停止当前任务",
        "/upload <路径> 上传当前工作区里的文件到 Telegram",
        "直接发送文档/图片：保存到当前工作区的 remote-codex-inbox/",
        "发送文档/图片并加说明：保存后自动让 Codex 处理",
        "/approval 查看审批策略",
        "",
        "授权后，直接发普通文字也会作为新的 Codex 任务执行。",
      ];
  return lines.join("\n");
}
