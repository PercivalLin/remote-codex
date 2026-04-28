import fs from "node:fs";
import type { Config } from "./types";
import { readCommandVersion, redactProxyUrl, validateConfig } from "./config";

export function runDoctor(config: Config): void {
  const checks: Array<{ level: "ok" | "warn" | "fail"; label: string; detail?: string }> = [];
  const pass = (label: string, detail = "") => checks.push({ level: "ok", label, detail });
  const warn = (label: string, detail = "") => checks.push({ level: "warn", label, detail });
  const fail = (label: string, detail = "") => checks.push({ level: "fail", label, detail });

  pass("Node.js", process.version);
  pass("Language", config.language);
  const codexVersion = readCommandVersion(config.codexBin);
  if (codexVersion) pass("Codex CLI", `${config.codexBin} (${codexVersion})`);
  else fail("Codex CLI", `not executable: ${config.codexBin}`);

  try {
    validateConfig(config, { requireTelegram: false });
    pass("remote-codex config", "required paths and executor settings are valid");
  } catch (error: any) {
    fail("remote-codex config", error.message);
  }
  if (config.telegramToken) pass("Telegram token", "configured");
  else warn("Telegram token", "missing; bot mode needs telegram.botToken in config");
  if (config.allowedChatIds.size > 0) pass("Telegram allowlist", Array.from(config.allowedChatIds).join(", "));
  else warn("Telegram allowlist", "empty; only /id will be answered");
  if (config.allowedUserIds.size > 0) pass("Telegram user allowlist", Array.from(config.allowedUserIds).join(", "));
  if (config.allowTelegramWorkspaceManagement) warn("Telegram workspace management", "enabled; authorized chats can add or create workspace allowlist entries");
  if (config.telegramProxyUrl) {
    pass("Telegram proxy", redactProxyUrl(config.telegramProxyUrl));
    if (!config.telegramProxyTlsRejectUnauthorized) warn("Telegram proxy TLS", "certificate verification disabled; use only with a trusted local proxy");
  }
  for (const project of config.projects.values()) {
    const label = `workspace ${project.alias}`;
    if (!fs.existsSync(project.workdir)) fail(label, `missing: ${project.workdir}`);
    else if (!fs.statSync(project.workdir).isDirectory()) fail(label, `not a directory: ${project.workdir}`);
    else pass(label, project.workdir);
  }

  console.log("Remote Codex doctor\n");
  for (const check of checks) {
    const prefix = check.level === "ok" ? "[ok]" : check.level === "warn" ? "[warn]" : "[fail]";
    console.log(`${prefix} ${check.label}${check.detail ? `: ${check.detail}` : ""}`);
  }
  if (checks.some((check) => check.level === "fail")) process.exitCode = 1;
}
