import { ApprovalManager } from "../approvals";
import { RemoteCodexBot } from "../bot";
import { CodexRunner } from "../codex";
import { loadConfig, loadConfigFile, redactProxyUrl } from "../config";
import { JobQueue } from "../jobs";
import { StateStore } from "../state";
import { TelegramClient } from "../telegram";
import type { Config } from "../types";

export function loadResolvedConfig(configPath: string): Config {
  return loadConfig(loadConfigFile(configPath), configPath);
}

export function loadServiceConfig(configPath: string): Config {
  try {
    return loadConfig(loadConfigFile(configPath, { allowInvalid: true }), configPath);
  } catch (error: any) {
    console.warn(`Ignoring invalid config for service cleanup: ${error.message}`);
    return loadConfig({}, configPath);
  }
}

export function createBot(config: Config, state: StateStore): RemoteCodexBot {
  const telegram = new TelegramClient(config);
  const approvals = new ApprovalManager(config, telegram);
  const runner = new CodexRunner(config, state);
  const jobs = new JobQueue(config, telegram, state, runner, approvals);
  return new RemoteCodexBot(config, telegram, state, jobs, approvals);
}

export function createJobQueue(config: Config, state: StateStore): JobQueue {
  const telegram = new TelegramClient(config);
  const approvals = new ApprovalManager(config, telegram);
  const runner = new CodexRunner(config, state);
  return new JobQueue(config, telegram, state, runner, approvals);
}

export async function runTelegramTest(config: Config): Promise<void> {
  if (!config.telegramToken) throw new Error("Missing Telegram bot token for telegram-test.");
  const telegram = new TelegramClient(config);
  const result = await telegram.request("getMe", {});
  console.log("Telegram getMe ok");
  console.log(`bot id=${result.id}`);
  console.log(`bot username=${result.username || "(none)"}`);
  console.log(`bot first name=${result.first_name || "(none)"}`);
  console.log(`proxy=${config.telegramProxyUrl ? redactProxyUrl(config.telegramProxyUrl) : "(none)"}`);
}
