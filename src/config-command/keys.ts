import { normalizeLanguage, normalizeProxyUrl } from "../config";
import { expandHome, parseBoolean, parseList } from "../utils";

export interface EditableConfigKey {
  name: string;
  path: string[];
  kind: "string" | "secret" | "list" | "boolean" | "number" | "path" | "proxy" | "approvalPolicy" | "executor" | "sandbox" | "language";
  secret?: boolean;
}

const EDITABLE_KEYS: EditableConfigKey[] = [
  { name: "language", path: ["language"], kind: "language" },
  { name: "telegram.botToken", path: ["telegram", "botToken"], kind: "secret", secret: true },
  { name: "telegram.allowedChatIds", path: ["telegram", "allowedChatIds"], kind: "list" },
  { name: "telegram.allowedUserIds", path: ["telegram", "allowedUserIds"], kind: "list" },
  { name: "telegram.allowWorkspaceManagement", path: ["telegram", "allowWorkspaceManagement"], kind: "boolean" },
  { name: "telegram.proxy.url", path: ["telegram", "proxy", "url"], kind: "proxy" },
  { name: "telegram.proxy.tlsRejectUnauthorized", path: ["telegram", "proxy", "tlsRejectUnauthorized"], kind: "boolean" },
  { name: "telegram.stream", path: ["telegram", "stream"], kind: "boolean" },
  { name: "telegram.streamIntervalMs", path: ["telegram", "streamIntervalMs"], kind: "number" },
  { name: "telegram.maxUploadBytes", path: ["telegram", "maxUploadBytes"], kind: "number" },
  { name: "codex.workdir", path: ["codex", "workdir"], kind: "path" },
  { name: "codex.defaultProject", path: ["codex", "defaultProject"], kind: "string" },
  { name: "codex.statePath", path: ["codex", "statePath"], kind: "path" },
  { name: "codex.bin", path: ["codex", "bin"], kind: "path" },
  { name: "codex.executor", path: ["codex", "executor"], kind: "executor" },
  { name: "codex.autoOpenApp", path: ["codex", "autoOpenApp"], kind: "boolean" },
  { name: "codex.approvalPolicy", path: ["codex", "approvalPolicy"], kind: "approvalPolicy" },
  { name: "codex.approvalTimeoutMs", path: ["codex", "approvalTimeoutMs"], kind: "number" },
  { name: "codex.sandbox", path: ["codex", "sandbox"], kind: "sandbox" },
  { name: "codex.model", path: ["codex", "model"], kind: "string" },
  { name: "codex.maxRunMs", path: ["codex", "maxRunMs"], kind: "number" },
  { name: "codex.maxPromptChars", path: ["codex", "maxPromptChars"], kind: "number" },
];

export function requireKnownConfigKey(name: string | undefined, usage: () => string): EditableConfigKey {
  const key = EDITABLE_KEYS.find((item) => item.name === String(name || "").trim());
  if (!key) {
    throw new Error(usage());
  }
  return key;
}

export function parseConfigValue(key: EditableConfigKey, rawValue: string): any {
  switch (key.kind) {
    case "boolean":
      return parseBoolean(rawValue, false);
    case "number":
      return parseStrictPositiveInt(rawValue, key.name);
    case "list":
      return parseList(rawValue);
    case "path":
      return expandHome(rawValue);
    case "proxy":
      return normalizeProxyUrl(rawValue);
    case "language":
      return normalizeLanguage(rawValue);
    case "approvalPolicy":
      if (!["never", "on-request", "on-failure", "untrusted"].includes(rawValue)) {
        throw new Error("codex.approvalPolicy must be never, on-request, on-failure, or untrusted.");
      }
      return rawValue;
    case "executor":
      if (!["app-server", "exec"].includes(rawValue)) throw new Error("codex.executor must be app-server or exec.");
      return rawValue;
    case "sandbox":
      if (!["read-only", "workspace-write"].includes(rawValue)) {
        throw new Error("codex.sandbox must be read-only or workspace-write.");
      }
      return rawValue;
    default:
      return rawValue;
  }
}

function parseStrictPositiveInt(rawValue: string, keyName: string): number {
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${keyName} must be a positive integer.`);
  }
  return parsed;
}
