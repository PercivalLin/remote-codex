import { asObject, firstDefined, isPlainObject } from "../utils";
import { isApprovalPolicy } from "./parse";

export function readExistingSettings(fileConfig: Record<string, any>): Record<string, string> {
  const telegram = asObject(fileConfig.telegram);
  const telegramProxy = typeof telegram.proxy === "string" ? { url: telegram.proxy } : asObject(telegram.proxy);
  const codex = asObject(fileConfig.codex);
  return {
    language: wizardString(firstDefined(fileConfig.language, telegram.language), "en"),
    telegramToken: wizardString(telegram.botToken),
    allowedChatIds: wizardList(telegram.allowedChatIds),
    allowedUserIds: wizardList(telegram.allowedUserIds),
    allowWorkspaceManagement: wizardString(telegram.allowWorkspaceManagement),
    telegramProxyUrl: wizardString(firstDefined(telegramProxy.url, telegram.proxyUrl)),
    proxyTlsRejectUnauthorized: wizardString(firstDefined(telegramProxy.tlsRejectUnauthorized, telegram.proxyTlsRejectUnauthorized)),
    workdir: wizardString(codex.workdir),
    projects: wizardProjects(codex.projects),
    defaultProject: wizardString(codex.defaultProject),
    statePath: wizardString(codex.statePath),
    codexBin: wizardString(codex.bin),
    autoOpenApp: wizardString(codex.autoOpenApp),
    approvalPolicy: wizardApprovalPolicy(codex.approvalPolicy),
    approvalTimeoutMs: wizardString(codex.approvalTimeoutMs),
    telegramStream: wizardString(telegram.stream),
    telegramStreamIntervalMs: wizardString(telegram.streamIntervalMs),
    telegramMaxUploadBytes: wizardString(telegram.maxUploadBytes),
    sandbox: wizardString(codex.sandbox),
    codexModel: wizardString(codex.model),
    maxRunMs: wizardString(codex.maxRunMs),
    pollTimeoutSeconds: wizardString(telegram.pollTimeoutSeconds),
    dropPendingUpdates: wizardString(telegram.dropPendingUpdates),
    maxPromptChars: wizardString(codex.maxPromptChars),
  };
}

function wizardString(value: any, fallbackValue = ""): string {
  const resolved = firstDefined(value, fallbackValue, "");
  return resolved === undefined || resolved === null ? "" : String(resolved);
}

function wizardList(value: any, fallbackValue = ""): string {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean).join(",");
  return wizardString(value, fallbackValue);
}

function wizardProjects(value: any, fallbackValue = ""): string {
  if (isPlainObject(value)) return Object.entries(value).map(([alias, projectPath]) => `${alias}=${projectPath}`).join(";");
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (Array.isArray(entry)) return `${entry[0]}=${entry[1]}`;
        if (isPlainObject(entry)) return `${entry.alias}=${entry.path || entry.workdir}`;
        return String(entry);
      })
      .join(";");
  }
  return wizardString(value, fallbackValue);
}

function wizardApprovalPolicy(value: any): string {
  const policy = wizardString(value);
  return isApprovalPolicy(policy) ? policy : "";
}
