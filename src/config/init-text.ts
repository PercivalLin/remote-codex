import type { Language } from "../types";

export interface InitText {
  writes: (configPath: string) => string;
  overwrite: string;
  kept: (configPath: string) => string;
  wrote: (configPath: string) => string;
  configured: string;
  telegramToken: string;
  allowedChatIds: string;
  allowedUserIds: string;
  allowWorkspaceManagement: string;
  telegramProxyUrl: string;
  proxyTlsRejectUnauthorized: string;
  defaultWorkdir: string;
  extraProjects: string;
  defaultProject: string;
  codexBin: string;
  autoOpenApp: string;
  approvalPolicy: string;
  telegramStream: string;
  sandbox: string;
}

export function initText(language: Language): InitText {
  if (language === "en") {
    return {
      writes: (configPath: string) => `This writes ${configPath}. Leave optional fields blank if you do not need them.`,
      overwrite: "Config already exists. Overwrite it? (y/N)",
      kept: (configPath: string) => `Kept existing ${configPath}`,
      wrote: (configPath: string) => `Wrote ${configPath}`,
      configured: "configured",
      telegramToken: "Telegram bot token",
      allowedChatIds: "Allowed Telegram chat ids (optional; leave blank first, then use /id after service starts)",
      allowedUserIds: "Allowed Telegram user ids (optional, comma-separated)",
      allowWorkspaceManagement: "Allow adding workspaces from Telegram (advanced)",
      telegramProxyUrl: "Telegram proxy URL or port (optional, example: 7890)",
      proxyTlsRejectUnauthorized: "Reject invalid Telegram TLS certificates",
      defaultWorkdir: "Default Codex workspace (blank=current directory)",
      extraProjects: "Extra workspaces (optional, example: api=/Users/you/projects/api)",
      defaultProject: "Default workspace alias",
      codexBin: "Codex CLI path",
      autoOpenApp: "Auto-open Codex App links",
      approvalPolicy: "Codex approval policy (never/on-request/on-failure/untrusted; example: on-request)",
      telegramStream: "Stream Codex output to Telegram",
      sandbox: "Codex sandbox (read-only/workspace-write)",
    };
  }
  return {
    writes: (configPath: string) => `将写入 ${configPath}。不需要的可选项可以直接留空。`,
    overwrite: "配置文件已经存在，是否覆盖？(y/N)",
    kept: (configPath: string) => `已保留现有配置 ${configPath}`,
    wrote: (configPath: string) => `已写入 ${configPath}`,
    configured: "已配置",
    telegramToken: "Telegram bot token",
    allowedChatIds: "允许的 Telegram chat id（可选；首次可留空，服务启动后发送 /id 获取）",
    allowedUserIds: "允许的 Telegram user id（可选，多个用逗号分隔）",
    allowWorkspaceManagement: "是否允许从 Telegram 添加工作区（高级选项）",
    telegramProxyUrl: "Telegram 代理 URL 或端口（可选，例如 7890）",
    proxyTlsRejectUnauthorized: "是否拒绝无效的 Telegram TLS 证书",
    defaultWorkdir: "默认 Codex 工作区（留空表示当前目录）",
    extraProjects: "额外工作区（可选，例如 api=/Users/you/projects/api）",
    defaultProject: "默认工作区别名",
    codexBin: "Codex CLI 路径",
    autoOpenApp: "是否自动打开 Codex App 链接",
    approvalPolicy: "Codex 审批策略（never/on-request/on-failure/untrusted；示例：on-request）",
    telegramStream: "是否把 Codex 输出流式发送到 Telegram",
    sandbox: "Codex 沙箱模式（read-only/workspace-write）",
  };
}
