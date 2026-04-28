import os from "node:os";
import path from "node:path";

export const DEFAULT_CONFIG_DIR = path.join(os.homedir(), ".remote-codex");
export const DEFAULT_CONFIG_PATH = path.join(DEFAULT_CONFIG_DIR, "config.json");
export const DEFAULT_STATE_PATH = path.join(DEFAULT_CONFIG_DIR, "state.json");
export const DEFAULT_LOG_DIR = path.join(DEFAULT_CONFIG_DIR, "logs");

export const APPROVAL_POLICIES = ["never", "on-request", "on-failure", "untrusted"] as const;
export const LANGUAGES = ["zh", "en"] as const;
