import type { Config } from "../types";
import type { StateStore } from "../state";
import { text } from "../i18n";

export interface TelegramWorkspaceMutation {
  action: "add" | "create";
  args: string[];
}

export function parseTelegramWorkspaceMutation(commandText: string): TelegramWorkspaceMutation | null {
  const match = commandText.match(/^\/workspaces\s+(add|create)\s+(\S+)(?:\s+(.+))?$/);
  if (match) {
    return { action: match[1] as "add" | "create", args: [match[2], (match[3] || "").trim()] };
  }
  const shortcut = commandText.match(/^\/workspace-(add|create)\s+(\S+)(?:\s+(.+))?$/);
  if (shortcut) {
    return { action: shortcut[1] as "add" | "create", args: [shortcut[2], (shortcut[3] || "").trim()] };
  }
  return null;
}

export function buildWorkspaceListMessage(config: Config, state: StateStore, chatId: string): string {
  const active = state.getActiveProject(chatId);
  const lines = [text(config, "可用工作区：", "Available workspaces:")];
  for (const project of config.projects.values()) {
    const marker = project.alias === active.alias ? "*" : "-";
    lines.push(`${marker} ${project.alias}: ${project.workdir}`);
  }
  lines.push(
    "",
    text(config, "发送 /workspace <别名> 切换当前 Telegram 会话的工作区。", "Send /workspace <alias> to switch this Telegram chat's active workspace.")
  );
  return lines.join("\n");
}

export function buildCurrentWorkspaceMessage(config: Config, state: StateStore, chatId: string): string {
  const project = state.getActiveProject(chatId);
  return text(config, `当前工作区：${project.alias}\n路径：${project.workdir}`, `Current workspace: ${project.alias}\nPath: ${project.workdir}`);
}

export function buildWorkspaceManagementDisabledMessage(config: Config): string {
  return text(
    config,
    [
      "Telegram 添加工作区没有开启。",
      "",
      "如需开启，请在这台电脑运行：",
      "remote-codex config set telegram.allowWorkspaceManagement true",
      "remote-codex service restart",
    ].join("\n"),
    [
      "Adding workspaces from Telegram is not enabled.",
      "",
      "To enable it, run on this computer:",
      "remote-codex config set telegram.allowWorkspaceManagement true",
      "remote-codex service restart",
    ].join("\n")
  );
}

export function buildWorkspaceMutationFailureMessage(config: Config, errorMessage: string): string {
  return text(
    config,
    [
      `添加工作区失败：${errorMessage}`,
      "",
      "用法：",
      "/workspaces add <别名> <已有路径>",
      "/workspaces create <别名> <新路径>",
    ].join("\n"),
    [
      `Failed to add workspace: ${errorMessage}`,
      "",
      "Usage:",
      "/workspaces add <alias> <existing-path>",
      "/workspaces create <alias> <new-path>",
    ].join("\n")
  );
}
