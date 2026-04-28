import type { AppServerMessage, Job, Language } from "../types";
import { buildAppThreadLink } from "../codex";
import { clampTelegramText } from "../telegram";

export function formatApprovalRequest(job: Job, message: AppServerMessage, language: Language = "en"): string {
  const params = message.params || {};
  const zh = language === "zh";
  const lines = zh
    ? [
        `#${job.id} 需要审批`,
        `类型：${formatApprovalMethod(message.method || "", language)}`,
        `工作区：${job.project.alias}`,
        `Codex App：${job.threadId ? buildAppThreadLink(job.threadId) : "线程尚未建立"}`,
      ]
    : [
        `#${job.id} needs approval`,
        `Type: ${formatApprovalMethod(message.method || "", language)}`,
        `Workspace: ${job.project.alias}`,
        `Codex App: ${job.threadId ? buildAppThreadLink(job.threadId) : "thread not created yet"}`,
      ];
  if (params.reason) lines.push(zh ? `原因：${params.reason}` : `Reason: ${params.reason}`);
  if (params.cwd) lines.push(zh ? `目录：${params.cwd}` : `Directory: ${params.cwd}`);
  if (typeof params.command === "string" && params.command) lines.push("", zh ? "命令：" : "Command:", clampTelegramText(String(params.command), 1000));
  if (Array.isArray(params.command)) lines.push("", zh ? "命令：" : "Command:", clampTelegramText(params.command.join(" "), 1000));
  if (params.networkApprovalContext) {
    const network = params.networkApprovalContext;
    lines.push(zh ? `网络：${[network.protocol, network.host].filter(Boolean).join("://") || JSON.stringify(network)}` : `Network: ${[network.protocol, network.host].filter(Boolean).join("://") || JSON.stringify(network)}`);
  }
  if (params.additionalPermissions) lines.push("", zh ? "额外权限：" : "Additional permissions:", formatPermissionProfile(params.additionalPermissions));
  if (params.permissions) lines.push("", zh ? "请求权限：" : "Requested permissions:", formatPermissionProfile(params.permissions));
  if (params.grantRoot) lines.push(zh ? `请求写入根目录：${params.grantRoot}` : `Requested write root: ${params.grantRoot}`);
  if (params.fileChanges && typeof params.fileChanges === "object") {
    const files = Object.keys(params.fileChanges).slice(0, 20);
    if (files.length > 0) lines.push("", zh ? "文件：" : "Files:", files.join("\n"));
  }
  lines.push(
    "",
    zh
      ? "安全策略：Telegram 只提供一次性允许；不会写入永久命令规则，也不会批准整场会话。看不清风险时请拒绝或打开 Codex App 查看。"
      : "Safety policy: Telegram only grants one-time approval. It never writes permanent command rules or approves the whole session. If the risk is unclear, deny it or open Codex App to inspect."
  );
  return clampTelegramText(lines.filter(Boolean).join("\n"), 3900);
}

function formatApprovalMethod(method: string, language: Language): string {
  const zh = language === "zh";
  switch (method) {
    case "item/commandExecution/requestApproval":
    case "execCommandApproval":
      return zh ? "命令执行" : "command execution";
    case "item/fileChange/requestApproval":
    case "applyPatchApproval":
      return zh ? "文件修改" : "file change";
    case "item/permissions/requestApproval":
      return zh ? "额外权限" : "additional permissions";
    default:
      return method;
  }
}

function formatPermissionProfile(profile: any): string {
  if (!profile || typeof profile !== "object") return "(无详细权限)";
  const lines = [];
  if (profile.network) lines.push(`network.enabled=${profile.network.enabled === true}`);
  if (profile.fileSystem) {
    if (Array.isArray(profile.fileSystem.read)) lines.push(`fs.read=${profile.fileSystem.read.join(", ") || "(empty)"}`);
    if (Array.isArray(profile.fileSystem.write)) lines.push(`fs.write=${profile.fileSystem.write.join(", ") || "(empty)"}`);
  }
  return lines.length > 0 ? lines.join("\n") : JSON.stringify(profile);
}
