import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config";
import { asObject, expandHome, isPlainObject } from "../utils";
import { workspacesUsage } from "./usage";

export function mutateWorkspaceConfig(
  input: Record<string, any>,
  configPath: string,
  action: string,
  args: string[]
): { config: Record<string, any>; message: string; createPath?: string } {
  const fileConfig = cloneConfig(input);
  const codex = ensureCodexObject(fileConfig);
  const projects = normalizeProjectObject(fileConfig, configPath);
  codex.projects = projects;
  if (!codex.workdir) codex.workdir = process.cwd();
  if (!codex.defaultProject) codex.defaultProject = "default";

  switch (action) {
    case "add":
      return addWorkspace(fileConfig, configPath, args, { create: false });
    case "create":
      return addWorkspace(fileConfig, configPath, args, { create: true });
    case "remove":
      return removeWorkspace(fileConfig, configPath, args);
    case "set-default":
      return setDefaultWorkspace(fileConfig, configPath, args);
    default:
      throw new Error(workspacesUsage());
  }
}

function addWorkspace(
  fileConfig: Record<string, any>,
  configPath: string,
  args: string[],
  options: { create: boolean }
): { config: Record<string, any>; message: string; createPath?: string } {
  const alias = requireAlias(args[0]);
  if (alias === "default") {
    throw new Error("Workspace alias 'default' is reserved for codex.workdir.");
  }
  const workspacePath = resolveWorkspaceArg(args[1]);
  const codex = ensureCodexObject(fileConfig);
  const projects = normalizeProjectObject(fileConfig, configPath);
  const current = loadConfig(fileConfig, configPath);

  if (current.projects.has(alias)) {
    throw new Error(`Workspace '${alias}' already exists.`);
  }
  if (!options.create) {
    assertWorkspaceDirectory(workspacePath);
  } else if (fs.existsSync(workspacePath)) {
    assertWorkspaceDirectory(workspacePath);
  }

  projects[alias] = workspacePath;
  codex.projects = projects;
  return {
    config: fileConfig,
    createPath: options.create && !fs.existsSync(workspacePath) ? workspacePath : undefined,
    message: `${options.create ? "Created" : "Added"} workspace '${alias}' -> ${workspacePath}`,
  };
}

function removeWorkspace(fileConfig: Record<string, any>, configPath: string, args: string[]): { config: Record<string, any>; message: string } {
  const alias = requireAlias(args[0]);
  if (alias === "default") {
    throw new Error("Workspace alias 'default' is backed by codex.workdir and cannot be removed.");
  }

  const codex = ensureCodexObject(fileConfig);
  const projects = normalizeProjectObject(fileConfig, configPath);
  const current = loadConfig(fileConfig, configPath);
  if (!current.projects.has(alias)) {
    throw new Error(`Workspace '${alias}' is not configured.`);
  }

  delete projects[alias];
  codex.projects = projects;
  if (codex.defaultProject === alias) {
    codex.defaultProject = "default";
  }
  return { config: fileConfig, message: `Removed workspace '${alias}'` };
}

function setDefaultWorkspace(fileConfig: Record<string, any>, configPath: string, args: string[]): { config: Record<string, any>; message: string } {
  const alias = requireAlias(args[0]);
  const codex = ensureCodexObject(fileConfig);
  const current = loadConfig(fileConfig, configPath);
  if (!current.projects.has(alias)) {
    throw new Error(`Workspace '${alias}' is not configured.`);
  }
  codex.defaultProject = alias;
  return { config: fileConfig, message: `Default workspace set to '${alias}'` };
}

function normalizeProjectObject(fileConfig: Record<string, any>, configPath: string): Record<string, string> {
  const codex = ensureCodexObject(fileConfig);
  if (isPlainObject(codex.projects)) {
    return { ...codex.projects };
  }

  const config = loadConfig(fileConfig, configPath);
  const projects: Record<string, string> = {};
  for (const [alias, project] of config.projects) {
    if (alias !== "default") {
      projects[alias] = project.workdir;
    }
  }
  return projects;
}

function ensureCodexObject(fileConfig: Record<string, any>): Record<string, any> {
  fileConfig.codex = asObject(fileConfig.codex);
  return fileConfig.codex;
}

function cloneConfig(input: Record<string, any>): Record<string, any> {
  return JSON.parse(JSON.stringify(input || {}));
}

function requireAlias(value: any): string {
  const alias = String(value || "").trim();
  if (!alias) {
    throw new Error(workspacesUsage());
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(alias)) {
    throw new Error(`Invalid workspace alias '${alias}'. Use letters, numbers, hyphen, or underscore.`);
  }
  return alias;
}

function resolveWorkspaceArg(value: any): string {
  const raw = String(value || "").trim();
  if (!raw) {
    throw new Error(workspacesUsage());
  }
  return path.resolve(expandHome(raw));
}

export function assertWorkspaceDirectory(workspacePath: string): void {
  if (!fs.existsSync(workspacePath)) {
    throw new Error(`Workspace path does not exist: ${workspacePath}`);
  }
  const stat = fs.lstatSync(workspacePath);
  if (stat.isSymbolicLink()) {
    throw new Error(`Workspace path must not be a symlink: ${workspacePath}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Workspace path is not a directory: ${workspacePath}`);
  }
}
