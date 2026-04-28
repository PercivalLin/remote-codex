import fs from "node:fs";
import path from "node:path";
import type { Project } from "./types";
import { expandHome, formatBytes } from "./utils";

export interface WorkspaceFile {
  realPath: string;
  relativePath: string;
  filename: string;
  size: number;
}

export interface IncomingWorkspaceFile {
  realPath: string;
  parentRealPath: string;
  relativePath: string;
  filename: string;
}

export const DEFAULT_INBOX_DIR = "remote-codex-inbox";

export function resolveWorkspaceFile(project: Project, requestedPath: string, maxBytes: number): WorkspaceFile {
  const rawPath = unquotePath(String(requestedPath || "").trim());
  if (!rawPath) throw new Error("缺少文件路径。");
  if (rawPath.includes("\0")) throw new Error("文件路径无效。");

  const workspaceRealPath = fs.realpathSync(project.workdir);
  const expandedPath = expandHome(rawPath);
  const candidatePath = path.isAbsolute(expandedPath)
    ? path.resolve(expandedPath)
    : path.resolve(project.workdir, expandedPath);

  let realPath: string;
  try {
    realPath = fs.realpathSync(candidatePath);
  } catch {
    throw new Error(`文件不存在：${rawPath}`);
  }

  if (!isPathInside(workspaceRealPath, realPath)) {
    throw new Error("只能上传当前工作区内的文件。");
  }

  const stat = fs.statSync(realPath);
  if (!stat.isFile()) throw new Error("只能上传普通文件，不能上传目录或特殊文件。");
  if (Number.isFinite(maxBytes) && stat.size > maxBytes) {
    throw new Error(`文件太大：${formatBytes(stat.size)}，上限是 ${formatBytes(maxBytes)}。`);
  }

  return {
    realPath,
    relativePath: path.relative(workspaceRealPath, realPath) || path.basename(realPath),
    filename: path.basename(realPath),
    size: stat.size,
  };
}

export function prepareIncomingWorkspaceFile(project: Project, originalFilename: string, inboxDir = DEFAULT_INBOX_DIR): IncomingWorkspaceFile {
  const workspaceRealPath = fs.realpathSync(project.workdir);
  const safeInboxDir = sanitizePathSegment(inboxDir || DEFAULT_INBOX_DIR);
  const safeFilename = sanitizeFilename(originalFilename || "telegram-file");
  const inboxPath = path.resolve(project.workdir, safeInboxDir);
  fs.mkdirSync(inboxPath, { recursive: true });
  const inboxRealPath = fs.realpathSync(inboxPath);
  if (!isPathInside(workspaceRealPath, inboxRealPath)) {
    throw new Error("接收目录必须位于当前工作区内。");
  }

  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
  const targetPath = uniqueFilePath(inboxRealPath, `${timestamp}-${safeFilename}`);
  if (!isPathInside(workspaceRealPath, targetPath)) {
    throw new Error("接收文件必须保存到当前工作区内。");
  }

  return {
    realPath: targetPath,
    parentRealPath: inboxRealPath,
    relativePath: path.relative(workspaceRealPath, targetPath),
    filename: path.basename(targetPath),
  };
}

export function unquotePath(value: string): string {
  const trimmed = String(value || "").trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === "\"" && last === "\"") || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

export function sanitizeFilename(value: string): string {
  const base = path.basename(String(value || "").replace(/\0/g, ""));
  const cleaned = base
    .replace(/[\/\\?%*:|"<>]/g, "_")
    .replace(/\s+/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || "telegram-file";
}

function sanitizePathSegment(value: string): string {
  return sanitizeFilename(value).replace(/\./g, "_") || DEFAULT_INBOX_DIR;
}

function uniqueFilePath(parentPath: string, filename: string): string {
  const ext = path.extname(filename);
  const stem = ext ? filename.slice(0, -ext.length) : filename;
  for (let index = 0; index < 1000; index += 1) {
    const suffix = index === 0 ? "" : `-${index}`;
    const candidate = path.join(parentPath, `${stem}${suffix}${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  throw new Error("无法生成唯一的接收文件名。");
}

export function isPathInside(parentPath: string, childPath: string): boolean {
  const relative = path.relative(parentPath, childPath);
  return relative === "" || Boolean(relative && !relative.startsWith("..") && !path.isAbsolute(relative));
}

export function chooseCommandApprovalDecision(params: any, action: string): string {
  if (action === "cancel") return "cancel";
  if (action !== "accept") return "decline";
  const decisions = Array.isArray(params.availableDecisions) ? params.availableDecisions : null;
  if (!decisions || decisions.includes("accept")) return "accept";
  return "decline";
}

export function sanitizeGrantedPermissions(permissions: any): any {
  if (!permissions || typeof permissions !== "object") return {};
  const granted: any = {};
  if (permissions.network && typeof permissions.network === "object") {
    granted.network = { enabled: permissions.network.enabled === true };
  }
  if (permissions.fileSystem && typeof permissions.fileSystem === "object") {
    const read = Array.isArray(permissions.fileSystem.read)
      ? permissions.fileSystem.read.filter((item: any) => typeof item === "string")
      : null;
    const write = Array.isArray(permissions.fileSystem.write)
      ? permissions.fileSystem.write.filter((item: any) => typeof item === "string")
      : null;
    granted.fileSystem = { read, write };
  }
  return granted;
}

export function buildApprovalResponse(pending: { method: string; params?: any }, action: string): any {
  const method = pending.method;
  const params = pending.params || {};
  if (method === "item/commandExecution/requestApproval") {
    return { decision: chooseCommandApprovalDecision(params, action) };
  }
  if (method === "item/fileChange/requestApproval") {
    return { decision: action === "accept" ? "accept" : action === "cancel" ? "cancel" : "decline" };
  }
  if (method === "item/permissions/requestApproval") {
    if (action !== "accept") return { permissions: {}, scope: "turn" };
    return { permissions: sanitizeGrantedPermissions(params.permissions), scope: "turn" };
  }
  if (method === "execCommandApproval" || method === "applyPatchApproval") {
    return { decision: action === "accept" ? "approved" : action === "cancel" ? "abort" : "denied" };
  }
  return {};
}

export function isApprovalRequest(method: string): boolean {
  return [
    "item/commandExecution/requestApproval",
    "item/fileChange/requestApproval",
    "item/permissions/requestApproval",
    "execCommandApproval",
    "applyPatchApproval",
  ].includes(method);
}
