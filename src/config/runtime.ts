import fs from "node:fs";
import path from "node:path";
import type { Config, Executor, SandboxMode } from "../types";
import {
  asObject,
  configValue,
  detectDefaultCodexBin,
  expandHome,
  firstDefined,
  parseBoolean,
  parseIdSet,
  parsePositiveInt,
} from "../utils";
import { DEFAULT_CONFIG_PATH } from "./constants";
import { defaultStatePathForConfigPath } from "./paths";
import { normalizeLanguage, normalizeProxyUrl, parseApprovalPolicy, parseProjects } from "./parse";

export function loadConfig(fileConfig: Record<string, any> = {}, configPath = DEFAULT_CONFIG_PATH): Config {
  const telegram = asObject(fileConfig.telegram);
  const telegramProxy = typeof telegram.proxy === "string" ? { url: telegram.proxy } : asObject(telegram.proxy);
  const codex = asObject(fileConfig.codex);
  const workdir = path.resolve(expandHome(configValue(codex.workdir, process.cwd())));
  const language = normalizeLanguage(configValue(firstDefined(fileConfig.language, telegram.language), "en"));

  return {
    configPath,
    configDir: path.dirname(configPath),
    language,
    telegramToken: String(configValue(telegram.botToken, "") || ""),
    allowedChatIds: parseIdSet(configValue(telegram.allowedChatIds, "")),
    allowedUserIds: parseIdSet(configValue(telegram.allowedUserIds, "")),
    allowTelegramWorkspaceManagement: parseBoolean(configValue(telegram.allowWorkspaceManagement, false), false),
    telegramProxyUrl: normalizeProxyUrl(configValue(firstDefined(telegramProxy.url, telegram.proxyUrl), "")),
    telegramProxyTlsRejectUnauthorized: parseBoolean(
      configValue(firstDefined(telegramProxy.tlsRejectUnauthorized, telegram.proxyTlsRejectUnauthorized), true),
      true
    ),
    telegramStream: parseBoolean(configValue(telegram.stream, true), true),
    telegramStreamIntervalMs: Math.max(1000, parsePositiveInt(configValue(telegram.streamIntervalMs, 3000), 3000)),
    telegramMaxUploadBytes: parsePositiveInt(configValue(telegram.maxUploadBytes, 45 * 1024 * 1024), 45 * 1024 * 1024),
    pollTimeoutSeconds: parsePositiveInt(configValue(telegram.pollTimeoutSeconds, 25), 25),
    dropPendingUpdates: parseBoolean(configValue(telegram.dropPendingUpdates, true), true),
    workdir,
    defaultProjectAlias: String(configValue(codex.defaultProject, "default") || "default"),
    projects: parseProjects(configValue(codex.projects, ""), workdir),
    statePath: path.resolve(expandHome(configValue(codex.statePath, defaultStatePathForConfigPath(configPath)))),
    codexBin: String(configValue(codex.bin, detectDefaultCodexBin()) || ""),
    executor: String(configValue(codex.executor, "app-server")) as Executor,
    autoOpenApp: parseBoolean(configValue(codex.autoOpenApp, true), true),
    approvalPolicy: parseApprovalPolicy(configValue(codex.approvalPolicy, "never")),
    approvalTimeoutMs: Math.max(30_000, parsePositiveInt(configValue(codex.approvalTimeoutMs, 10 * 60 * 1000), 10 * 60 * 1000)),
    codexSandbox: String(configValue(codex.sandbox, "workspace-write")) as SandboxMode,
    codexModel: String(configValue(codex.model, "") || ""),
    maxRunMs: parsePositiveInt(configValue(codex.maxRunMs, 30 * 60 * 1000), 30 * 60 * 1000),
    maxPromptChars: parsePositiveInt(configValue(codex.maxPromptChars, 12000), 12000),
  };
}

export function validateConfig(config: Config, options: { requireTelegram?: boolean } = {}): void {
  if (options.requireTelegram && !config.telegramToken) {
    throw new Error("Missing Telegram bot token. Run remote-codex init first.");
  }
  if (!fs.existsSync(config.workdir)) {
    throw new Error(`Default workspace does not exist: ${config.workdir}`);
  }
  for (const project of config.projects.values()) {
    if (!fs.existsSync(project.workdir)) {
      throw new Error(`Project '${project.alias}' path does not exist: ${project.workdir}`);
    }
    const stat = fs.lstatSync(project.workdir);
    if (stat.isSymbolicLink()) {
      throw new Error(`Project '${project.alias}' path must not be a symlink: ${project.workdir}`);
    }
    if (!stat.isDirectory()) {
      throw new Error(`Project '${project.alias}' is not a directory: ${project.workdir}`);
    }
  }
  if (!config.projects.has(config.defaultProjectAlias)) {
    throw new Error(`Default workspace alias '${config.defaultProjectAlias}' is not configured in codex.projects.`);
  }
  if (!["read-only", "workspace-write"].includes(config.codexSandbox)) {
    throw new Error("codex.sandbox must be read-only or workspace-write. This bridge refuses danger-full-access.");
  }
  if (!["never", "on-request", "on-failure", "untrusted"].includes(config.approvalPolicy)) {
    throw new Error("codex.approvalPolicy must be never, on-request, on-failure, or untrusted.");
  }
  if (!["app-server", "exec"].includes(config.executor)) {
    throw new Error("codex.executor must be app-server or exec.");
  }
  if (config.executor === "exec" && config.approvalPolicy !== "never") {
    throw new Error("codex.executor=exec does not support Telegram approvals. Use executor=app-server or set codex.approvalPolicy to never.");
  }
}
