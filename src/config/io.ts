import fs from "node:fs";
import path from "node:path";
import { expandHome, isPlainObject } from "../utils";
import { DEFAULT_CONFIG_PATH } from "./constants";

export function resolveConfigPath(cliPath?: string): string {
  const value = cliPath || process.env.REMOTE_CODEX_CONFIG || DEFAULT_CONFIG_PATH;
  return path.resolve(expandHome(value));
}

export function loadConfigFile(configPath: string, options: { allowInvalid?: boolean } = {}): Record<string, any> {
  if (!fs.existsSync(configPath)) {
    return {};
  }
  assertRegularFile(configPath);
  ensurePrivateFile(configPath, "config");

  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (!isPlainObject(parsed)) {
      throw new Error("top-level value must be an object");
    }
    return parsed;
  } catch (error: any) {
    if (options.allowInvalid) {
      console.warn(`Ignoring invalid config while starting: ${error.message}`);
      return {};
    }
    throw new Error(`Failed to read ${configPath}: ${error.message}`);
  }
}

export function writeConfigFile(configPath: string, config: any): void {
  assertRegularFile(configPath, { allowMissing: true });
  fs.mkdirSync(path.dirname(configPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(configPath, 0o600);
}

function assertRegularFile(filePath: string, options: { allowMissing?: boolean } = {}): void {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(filePath);
  } catch (error: any) {
    if (options.allowMissing && error.code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to use symlinked config file: ${filePath}`);
  }
  if (!stat.isFile()) {
    throw new Error(`Config path is not a regular file: ${filePath}`);
  }
}

function ensurePrivateFile(filePath: string, label: string): void {
  const mode = fs.statSync(filePath).mode & 0o777;
  if ((mode & 0o077) !== 0) {
    try {
      fs.chmodSync(filePath, 0o600);
    } catch (error: any) {
      throw new Error(`${label} file is readable by group/others and could not be secured with chmod 600: ${error.message}`);
    }
    const fixedMode = fs.statSync(filePath).mode & 0o777;
    if ((fixedMode & 0o077) !== 0) {
      throw new Error(`${label} file is readable by group/others; run chmod 600 ${filePath}`);
    }
  }
}
