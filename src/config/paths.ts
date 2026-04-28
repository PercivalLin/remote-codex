import path from "node:path";
import { DEFAULT_CONFIG_PATH, DEFAULT_LOG_DIR, DEFAULT_STATE_PATH } from "./constants";

export function isDefaultConfigPath(configPath = DEFAULT_CONFIG_PATH): boolean {
  return path.resolve(configPath) === path.resolve(DEFAULT_CONFIG_PATH);
}

export function defaultStatePathForConfigPath(configPath = DEFAULT_CONFIG_PATH): string {
  if (isDefaultConfigPath(configPath)) return DEFAULT_STATE_PATH;
  return path.join(path.dirname(path.resolve(configPath)), "state.json");
}

export function logDirForConfigPath(configPath = DEFAULT_CONFIG_PATH): string {
  if (isDefaultConfigPath(configPath)) return DEFAULT_LOG_DIR;
  return path.join(path.dirname(path.resolve(configPath)), "logs");
}
