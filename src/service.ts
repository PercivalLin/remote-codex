import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { Config } from "./types";
import { logDirForConfigPath } from "./config";
import { buildServicePlist, serviceLabelForConfigPath, servicePlistPath } from "./service/plist";

export { buildServicePlist, escapePlistString, serviceLabelForConfigPath, servicePlistPath } from "./service/plist";

interface ServiceRuntime {
  spawnSync: typeof spawnSync;
  log: (message: string) => void;
  getUid: () => number;
}

const defaultRuntime: ServiceRuntime = {
  spawnSync,
  log: (message: string) => console.log(message),
  getUid: () => (typeof process.getuid === "function" ? process.getuid() : 501),
};

export function runServiceCommand(action: string, config: Config, nodeBin = process.execPath, runtime: ServiceRuntime = defaultRuntime): void {
  switch (action) {
    case "install":
      installService(config, nodeBin, runtime);
      break;
    case "uninstall":
      stopService(config, runtime);
      fs.rmSync(servicePlistPath(config.configPath), { force: true });
      runtime.log(`Removed ${servicePlistPath(config.configPath)}`);
      break;
    case "start":
      startService(config, runtime);
      break;
    case "stop":
      stopService(config, runtime);
      break;
    case "restart":
      stopService(config, runtime);
      startService(config, runtime);
      break;
    case "status":
      printServiceStatus(config, runtime);
      break;
    default:
      throw new Error("Usage: remote-codex service install|uninstall|start|stop|restart|status");
  }
}

function installService(config: Config, nodeBin: string, runtime: ServiceRuntime): void {
  const cliPath = fs.realpathSync(path.join(__dirname, "cli.js"));
  const plistPath = servicePlistPath(config.configPath);
  const logDir = logDirForConfigPath(config.configPath);
  fs.mkdirSync(path.dirname(plistPath), { recursive: true, mode: 0o700 });
  fs.mkdirSync(config.configDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(logDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(logDir, 0o700);
  const plist = buildServicePlist(config, nodeBin, cliPath, logDir);
  fs.writeFileSync(plistPath, plist, { mode: 0o600 });
  fs.chmodSync(plistPath, 0o600);
  runtime.log(`Wrote ${plistPath}`);
}

function startService(config: Config, runtime: ServiceRuntime): void {
  const plistPath = servicePlistPath(config.configPath);
  if (!fs.existsSync(plistPath)) {
    throw new Error(`Service is not installed. Run remote-codex service install first.`);
  }
  const domain = launchdDomain(runtime);
  if (isServiceLoaded(config, runtime)) {
    runtime.log(`Loaded ${plistPath}`);
    return;
  }
  const modern = runLaunchctl(["bootstrap", domain, plistPath], runtime);
  if (!modern.ok) {
    const legacy = runLaunchctl(["load", plistPath], runtime);
    if (!legacy.ok && !isServiceLoaded(config, runtime)) {
      throw new Error(["Failed to load service.", `bootstrap: ${modern.message}`, `load: ${legacy.message}`].join("\n"));
    }
  }
  runtime.log(`Loaded ${plistPath}`);
}

function stopService(config: Config, runtime: ServiceRuntime): void {
  const label = serviceLabelForConfigPath(config.configPath);
  const plistPath = servicePlistPath(config.configPath);
  const target = `${launchdDomain(runtime)}/${label}`;
  const modern = runLaunchctl(["bootout", target], runtime);
  if (!modern.ok) {
    const legacy = runLaunchctl(["unload", plistPath], runtime);
    if (!legacy.ok && !isServiceNotLoaded(modern.message) && !isServiceNotLoaded(legacy.message)) {
      throw new Error(["Failed to unload service.", `bootout: ${modern.message}`, `unload: ${legacy.message}`].join("\n"));
    }
  }
  runtime.log(`Unloaded ${plistPath}`);
}

function printServiceStatus(config: Config, runtime: ServiceRuntime): void {
  const label = serviceLabelForConfigPath(config.configPath);
  const result = runtime.spawnSync("launchctl", ["print", `${launchdDomain(runtime)}/${label}`], { encoding: "utf8" });
  const loaded = result.status === 0;
  const text = `${result.stdout || ""}${result.stderr || ""}`;
  const pid = text.match(/\bpid = (\d+)/)?.[1] || "";
  const state = text.match(/\bstate = ([^\n]+)/)?.[1]?.trim() || (loaded ? "loaded" : "unloaded");
  runtime.log(`label=${label}`);
  runtime.log(`plist=${servicePlistPath(config.configPath)}`);
  runtime.log(`config=${config.configPath}`);
  runtime.log(`logs=${logDirForConfigPath(config.configPath)}`);
  runtime.log(`loaded=${loaded}`);
  runtime.log(`state=${state}`);
  if (pid) runtime.log(`pid=${pid}`);
}

function isServiceLoaded(config: Config, runtime: ServiceRuntime): boolean {
  const label = serviceLabelForConfigPath(config.configPath);
  return runtime.spawnSync("launchctl", ["print", `${launchdDomain(runtime)}/${label}`], { encoding: "utf8" }).status === 0;
}

function launchdDomain(runtime: ServiceRuntime): string {
  return `gui/${runtime.getUid()}`;
}

function runLaunchctl(args: string[], runtime: ServiceRuntime): { ok: boolean; message: string } {
  const result = runtime.spawnSync("launchctl", args, { encoding: "utf8" });
  const message = (result.error?.message || result.stderr || result.stdout || `launchctl ${args.join(" ")} failed`).trim();
  return { ok: result.status === 0 && !result.error, message };
}

function isServiceNotLoaded(message: string): boolean {
  return /not loaded|no such process|could not find service|service is not loaded|no such file/i.test(message);
}
