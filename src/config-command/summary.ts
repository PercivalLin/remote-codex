import type { Config } from "../types";
import { logDirForConfigPath, redactProxyUrl } from "../config";
import { formatBytes, formatDuration } from "../utils";

export function configSummaryLines(config: Config): string[] {
  const lines = [
    "Remote Codex config",
    "",
    `config=${config.configPath}`,
    `language=${config.language}`,
    `state=${config.statePath}`,
    `logs=${logDirForConfigPath(config.configPath)}`,
    `telegram.token=${config.telegramToken ? "configured" : "missing"}`,
    `telegram.allowedChatIds=${config.allowedChatIds.size}`,
    `telegram.allowedUserIds=${config.allowedUserIds.size}`,
    `telegram.allowWorkspaceManagement=${config.allowTelegramWorkspaceManagement}`,
    `telegram.proxy=${config.telegramProxyUrl ? redactProxyUrl(config.telegramProxyUrl) : "(none)"}`,
    `telegram.stream=${config.telegramStream} interval=${config.telegramStreamIntervalMs}ms`,
    `telegram.maxUploadBytes=${formatBytes(config.telegramMaxUploadBytes)}`,
    `codex.executor=${config.executor}`,
    `codex.bin=${config.codexBin}`,
    `codex.defaultProject=${config.defaultProjectAlias}`,
    `codex.approvalPolicy=${config.approvalPolicy}`,
    `codex.sandbox=${config.codexSandbox}`,
    `codex.model=${config.codexModel || "(default)"}`,
    `codex.maxRun=${formatDuration(config.maxRunMs)}`,
    "workspaces:",
  ];

  for (const project of config.projects.values()) {
    const marker = project.alias === config.defaultProjectAlias ? " *" : "";
    lines.push(`  ${project.alias}${marker}\t${project.workdir}`);
  }

  return lines;
}
