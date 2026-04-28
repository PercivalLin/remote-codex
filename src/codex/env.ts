const SAFE_EXACT_ENV = [
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "TMPDIR",
  "TMP",
  "TEMP",
  "LANG",
  "LC_ALL",
  "TERM",
  "TERM_PROGRAM",
  "COLORTERM",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  "XDG_DATA_HOME",
  "APPDATA",
  "LOCALAPPDATA",
  "PROGRAMDATA",
  "USERPROFILE",
  "SystemRoot",
  "WINDIR",
  "ComSpec",
  "PATHEXT",
] as const;

const SAFE_PREFIXES = ["LC_"];
const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SENSITIVE_ENV_PATTERN = /(TOKEN|SECRET|KEY|PASSWORD|PASS|CREDENTIAL|AUTH|COOKIE|SESSION|PROXY)/i;

export function buildCodexChildEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const safeExact = new Set<string>(SAFE_EXACT_ENV);

  for (const name of Object.keys(source)) {
    if (!source[name]) continue;
    if (safeExact.has(name) || SAFE_PREFIXES.some((prefix) => name.startsWith(prefix))) {
      if (!SENSITIVE_ENV_PATTERN.test(name)) env[name] = source[name];
    }
  }

  for (const name of parseExplicitPassthrough(source.REMOTE_CODEX_CODEX_ENV_ALLOWLIST)) {
    if (source[name] !== undefined) env[name] = source[name];
  }

  return env;
}

function parseExplicitPassthrough(value: string | undefined): string[] {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => ENV_NAME_PATTERN.test(item));
}
