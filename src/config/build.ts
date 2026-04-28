import { parseBoolean, parseList, parsePositiveInt } from "../utils";
import { normalizeLanguage, parseApprovalPolicy, parseProjects } from "./parse";

export function buildConfigFile(settings: Record<string, any>): any {
  const projects = parseProjects(settings.extraProjects, settings.defaultWorkdir);
  const projectConfig: Record<string, string> = {};
  for (const [alias, project] of projects) {
    if (alias !== "default") {
      projectConfig[alias] = project.workdir;
    }
  }
  return {
    language: normalizeLanguage(settings.language),
    telegram: {
      botToken: settings.telegramToken,
      allowedChatIds: parseList(settings.allowedChatIds),
      allowedUserIds: parseList(settings.allowedUserIds),
      allowWorkspaceManagement: parseBoolean(settings.allowWorkspaceManagement, false),
      proxy: {
        url: settings.telegramProxyUrl,
        tlsRejectUnauthorized: parseBoolean(settings.proxyTlsRejectUnauthorized, true),
      },
      pollTimeoutSeconds: parsePositiveInt(settings.pollTimeoutSeconds, 25),
      dropPendingUpdates: parseBoolean(settings.dropPendingUpdates, true),
      stream: parseBoolean(settings.telegramStream, true),
      streamIntervalMs: Math.max(1000, parsePositiveInt(settings.telegramStreamIntervalMs, 3000)),
      maxUploadBytes: parsePositiveInt(settings.telegramMaxUploadBytes, 45 * 1024 * 1024),
    },
    codex: {
      workdir: settings.defaultWorkdir,
      projects: projectConfig,
      defaultProject: settings.defaultProject,
      statePath: settings.statePath,
      bin: settings.codexBin,
      executor: "app-server",
      autoOpenApp: parseBoolean(settings.autoOpenApp, true),
      approvalPolicy: parseApprovalPolicy(settings.approvalPolicy),
      approvalTimeoutMs: Math.max(30_000, parsePositiveInt(settings.approvalTimeoutMs, 10 * 60 * 1000)),
      sandbox: settings.sandbox,
      model: settings.codexModel,
      maxRunMs: parsePositiveInt(settings.maxRunMs, 30 * 60 * 1000),
      maxPromptChars: parsePositiveInt(settings.maxPromptChars, 12000),
    },
  };
}
