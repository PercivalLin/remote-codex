import fs from "node:fs";
import type { Config } from "./types";
import {
  loadConfig,
  loadConfigFile,
  validateConfig,
  writeConfigFile,
} from "./config";
import { workspaceLines } from "./workspaces/format";
import { assertWorkspaceDirectory, mutateWorkspaceConfig } from "./workspaces/mutations";
import { normalizeWorkspaceAction, workspacesUsage } from "./workspaces/usage";

export { workspaceLines } from "./workspaces/format";
export { mutateWorkspaceConfig } from "./workspaces/mutations";

export function runWorkspacesCommand(action: string, args: string[], configPath: string): void {
  const resolvedAction = normalizeWorkspaceAction(action);
  if (resolvedAction === "list") {
    printWorkspaceList(loadResolvedConfig(configPath));
    return;
  }

  const fileConfig = loadConfigFile(configPath);
  validateConfig(loadConfig(fileConfig, configPath), { requireTelegram: false });
  const result = mutateWorkspaceConfig(fileConfig, configPath, resolvedAction, args);
  const createdPath = prepareWorkspaceFilesystem(result.createPath);
  try {
    validateConfig(loadConfig(result.config, configPath), { requireTelegram: false });
    writeConfigFile(configPath, result.config);
  } catch (error) {
    cleanupCreatedWorkspace(createdPath);
    throw error;
  }
  console.log(result.message);
}

function printWorkspaceList(config: Config): void {
  console.log(workspaceLines(config).join("\n"));
}

function loadResolvedConfig(configPath: string): Config {
  return loadConfig(loadConfigFile(configPath), configPath);
}

export function workspaceCommandUsage(): string {
  return workspacesUsage();
}

export function prepareWorkspaceFilesystem(createPath?: string): string | undefined {
  if (!createPath) return undefined;
  fs.mkdirSync(createPath, { recursive: true });
  assertWorkspaceDirectory(createPath);
  return createPath;
}

export function cleanupCreatedWorkspace(createdPath?: string): void {
  if (!createdPath) return;
  try {
    fs.rmdirSync(createdPath);
  } catch {
    // Best effort only. Never remove recursively because the path may now contain user files.
  }
}
