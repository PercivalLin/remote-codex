import fs from "node:fs";
import path from "node:path";
import type { Config } from "./types";
import {
  logDirForConfigPath,
  loadConfig,
  loadConfigFile,
  validateConfig,
  writeConfigFile,
} from "./config";
import { servicePlistPath } from "./service";
import { parseList } from "./utils";
import { parseConfigValue, requireKnownConfigKey } from "./config-command/keys";
import { getNestedValue, setNestedValue } from "./config-command/nested";
import { configSummaryLines } from "./config-command/summary";
import { redactProxyUrl } from "./config";

export { configSummaryLines } from "./config-command/summary";

export function runConfigCommand(action: string, configPath: string, args: string[] = []): void {
  switch (action || "show") {
    case "path":
    case "paths":
      printConfigPaths(configPath);
      return;
    case "show":
      printConfigSummary(loadResolvedConfig(configPath));
      return;
    case "validate":
      validateConfig(loadResolvedConfig(configPath), { requireTelegram: false });
      console.log("Config ok");
      return;
    case "get":
      printConfigValue(configPath, args);
      return;
    case "set":
      updateConfigValue(configPath, args, "set");
      return;
    case "add":
      updateConfigValue(configPath, args, "add");
      return;
    case "remove":
    case "rm":
      updateConfigValue(configPath, args, "remove");
      return;
    default:
      throw new Error(configUsage());
  }
}

function printConfigSummary(config: Config): void {
  console.log(configSummaryLines(config).join("\n"));
}

function printConfigPaths(configPath: string): void {
  const logDir = logDirForConfigPath(configPath);
  let statePath = "";
  try {
    statePath = loadResolvedConfig(configPath).statePath;
  } catch {
    statePath = path.join(path.dirname(configPath), "state.json");
  }

  console.log(`config=${configPath}`);
  console.log(`configExists=${fs.existsSync(configPath)}`);
  console.log(`state=${statePath}`);
  console.log(`logs=${logDir}`);
  console.log(`stdoutLog=${path.join(logDir, "out.log")}`);
  console.log(`stderrLog=${path.join(logDir, "err.log")}`);
  console.log(`servicePlist=${servicePlistPath(configPath)}`);
}

function loadResolvedConfig(configPath: string): Config {
  return loadConfig(loadConfigFile(configPath), configPath);
}

function printConfigValue(configPath: string, args: string[]): void {
  const key = requireKnownConfigKey(args[0], configUsage);
  const config = loadConfigFile(configPath);
  const value = getNestedValue(config, key.path);
  if (key.secret) {
    console.log(value ? "configured" : "missing");
    return;
  }
  if (key.kind === "proxy") {
    console.log(value ? redactProxyUrl(String(value)) : "");
    return;
  }
  if (Array.isArray(value)) console.log(value.join(","));
  else if (value === undefined || value === null || value === "") console.log("");
  else console.log(String(value));
}

function updateConfigValue(configPath: string, args: string[], mode: "set" | "add" | "remove"): void {
  const key = requireKnownConfigKey(args[0], configUsage);
  const rawValue = args.slice(1).join(" ").trim();
  if (!rawValue) {
    throw new Error(configUsage());
  }
  if ((mode === "add" || mode === "remove") && key.kind !== "list") {
    throw new Error(`config ${mode} only supports list keys: telegram.allowedChatIds, telegram.allowedUserIds`);
  }

  const fileConfig = loadConfigFile(configPath);
  const nextConfig = JSON.parse(JSON.stringify(fileConfig || {}));
  if (mode === "set") {
    setNestedValue(nextConfig, key.path, parseConfigValue(key, rawValue));
  } else {
    const current = parseList(getNestedValue(nextConfig, key.path));
    const item = String(rawValue).trim();
    const updated = mode === "add"
      ? Array.from(new Set([...current, item].filter(Boolean)))
      : current.filter((value) => value !== item);
    setNestedValue(nextConfig, key.path, updated);
  }

  validateConfig(loadConfig(nextConfig, configPath), { requireTelegram: false });
  writeConfigFile(configPath, nextConfig);
  console.log(`${mode === "set" ? "Set" : mode === "add" ? "Added" : "Removed"} ${key.name}`);
}

function configUsage(): string {
  return [
    "Usage:",
    "  remote-codex config show|path|validate",
    "  remote-codex config get <key>",
    "  remote-codex config set <key> <value>",
    "  remote-codex config add telegram.allowedChatIds <chatId>",
    "  remote-codex config add telegram.allowedUserIds <userId>",
    "  remote-codex config remove telegram.allowedChatIds <chatId>",
    "  remote-codex config remove telegram.allowedUserIds <userId>",
    "",
    "Common keys:",
    "  language",
    "  telegram.botToken",
    "  telegram.allowedChatIds",
    "  telegram.allowedUserIds",
    "  telegram.allowWorkspaceManagement",
    "  telegram.proxy.url",
    "  codex.workdir",
    "  codex.approvalPolicy",
    "  codex.sandbox",
  ].join("\n");
}
