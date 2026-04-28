import path from "node:path";
import type { ApprovalPolicy, Language, Project } from "../types";
import { expandHome, isPlainObject } from "../utils";
import { APPROVAL_POLICIES, LANGUAGES } from "./constants";

export function parseProjects(value: any, defaultWorkdir: string): Map<string, Project> {
  const projects = new Map<string, Project>();
  projects.set("default", { alias: "default", workdir: path.resolve(defaultWorkdir) });
  if (isPlainObject(value)) {
    for (const [alias, rawPath] of Object.entries(value)) addProject(projects, alias, rawPath);
    return projects;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (Array.isArray(entry)) addProject(projects, entry[0], entry[1]);
      else if (isPlainObject(entry)) addProject(projects, entry.alias, entry.path || entry.workdir);
      else addProjectFromString(projects, String(entry));
    }
    return projects;
  }
  for (const entry of String(value || "").split(/[;\n]+/)) addProjectFromString(projects, entry);
  return projects;
}

export function normalizeProxyUrl(value: any): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let candidate = raw;
  if (/^\d+$/.test(candidate)) candidate = `http://127.0.0.1:${candidate}`;
  else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) candidate = `http://${candidate}`;
  const parsed = new URL(candidate);
  if (!["http:", "https:", "socks5:", "socks5h:"].includes(parsed.protocol)) {
    throw new Error("Telegram proxy must use http://, https://, socks5://, socks5h://, or a bare port like 7890.");
  }
  if (!parsed.hostname) throw new Error("Telegram proxy is missing a host.");
  return parsed.toString();
}

export function redactProxyUrl(value: string): string {
  if (!value) return "";
  try {
    const proxy = new URL(value);
    if (proxy.username || proxy.password) {
      proxy.username = "***";
      proxy.password = "***";
    }
    return proxy.toString();
  } catch {
    return "(invalid)";
  }
}

export function parseApprovalPolicy(value: any): ApprovalPolicy {
  const policy = String(value || "never").trim() || "never";
  if (!isApprovalPolicy(policy)) {
    throw new Error("codex.approvalPolicy must be never, on-request, on-failure, or untrusted.");
  }
  return policy as ApprovalPolicy;
}

export function normalizeLanguage(value: any): Language {
  const language = String(value || "en").trim().toLowerCase();
  if (language.startsWith("zh")) return "zh";
  if (language.startsWith("en")) return "en";
  if ((LANGUAGES as readonly string[]).includes(language)) return language as Language;
  throw new Error("language must be zh or en.");
}

export function isApprovalPolicy(value: string): value is ApprovalPolicy {
  return (APPROVAL_POLICIES as readonly string[]).includes(value);
}

function addProjectFromString(projects: Map<string, Project>, entry: string): void {
  const trimmed = String(entry || "").trim();
  if (!trimmed) return;
  const equalsIndex = trimmed.indexOf("=");
  if (equalsIndex === -1) throw new Error(`Invalid workspace entry '${trimmed}'. Use alias=/absolute/path.`);
  addProject(projects, trimmed.slice(0, equalsIndex).trim(), trimmed.slice(equalsIndex + 1).trim());
}

function addProject(projects: Map<string, Project>, alias: any, rawPath: any): void {
  const cleanAlias = String(alias || "").trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanAlias)) {
    throw new Error(`Invalid workspace alias '${cleanAlias}'. Use letters, numbers, hyphen, or underscore.`);
  }
  const cleanPath = String(rawPath || "").trim();
  if (!cleanPath) throw new Error(`Workspace '${cleanAlias}' is missing a path.`);
  projects.set(cleanAlias, { alias: cleanAlias, workdir: path.resolve(expandHome(cleanPath)) });
}
