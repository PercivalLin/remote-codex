import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import type { Config } from "../types";
import { DEFAULT_CONFIG_PATH } from "../config/constants";
import { isDefaultConfigPath, logDirForConfigPath } from "../config/paths";

export const SERVICE_LABEL = "local.remote-codex";

export function serviceLabelForConfigPath(configPath = DEFAULT_CONFIG_PATH): string {
  if (isDefaultConfigPath(configPath)) return SERVICE_LABEL;
  const hash = crypto.createHash("sha256").update(path.resolve(configPath)).digest("hex").slice(0, 12);
  return `${SERVICE_LABEL}.${hash}`;
}

export function servicePlistPath(configPath = DEFAULT_CONFIG_PATH): string {
  return path.join(os.homedir(), "Library", "LaunchAgents", `${serviceLabelForConfigPath(configPath)}.plist`);
}

export function buildServicePlist(config: Config, nodeBin: string, cliPath: string, logDir = logDirForConfigPath(config.configPath)): string {
  const xml = escapePlistString;
  const label = serviceLabelForConfigPath(config.configPath);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${xml(label)}</string>
  <key>WorkingDirectory</key>
  <string>${xml(config.configDir)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(nodeBin)}</string>
    <string>${xml(cliPath)}</string>
    <string>run</string>
    <string>--config</string>
    <string>${xml(config.configPath)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${xml(path.join(logDir, "out.log"))}</string>
  <key>StandardErrorPath</key>
  <string>${xml(path.join(logDir, "err.log"))}</string>
</dict>
</plist>
`;
}

export function escapePlistString(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
