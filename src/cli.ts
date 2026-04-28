#!/usr/bin/env node

import {
  resolveConfigPath,
  runInitWizard,
  validateConfig,
} from "./config";
import { runConfigCommand } from "./config-command";
import { runDoctor } from "./doctor";
import { runLogsCommand } from "./logs";
import { runServiceCommand } from "./service";
import { StateStore } from "./state";
import { runWorkspacesCommand } from "./workspaces";
import { parseCliArgs } from "./cli/parse";
import { printUsage } from "./cli/usage";
import { createBot, createJobQueue, loadResolvedConfig, loadServiceConfig, runTelegramTest } from "./cli/runtime";

export { parseCliArgs } from "./cli/parse";

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help || cli.command === "help") {
    printUsage();
    return;
  }
  const configPath = resolveConfigPath(cli.configPath);

  if (cli.command === "init") {
    await runInitWizard(configPath);
    return;
  }
  if (cli.command === "config") {
    runConfigCommand(cli.configAction || "show", configPath, cli.configArgs || []);
    return;
  }
  if (cli.command === "logs") {
    runLogsCommand(cli.logsTarget || "paths", cli.tailLines, configPath);
    return;
  }
  if (cli.command === "workspaces") {
    runWorkspacesCommand(cli.workspacesAction || "list", cli.workspacesArgs || [], configPath);
    return;
  }
  if (cli.command === "service") {
    const action = cli.serviceAction || "status";
    const strict = ["install", "start", "restart"].includes(action);
    const config = strict ? loadResolvedConfig(configPath) : loadServiceConfig(configPath);
    if (strict) {
      validateConfig(config, { requireTelegram: true });
    }
    runServiceCommand(action, config, cli.nodeBin);
    return;
  }

  const config = loadResolvedConfig(configPath);
  const state = new StateStore(config);
  state.load();

  switch (cli.command) {
    case "doctor":
      runDoctor(config);
      return;
    case "telegram-test":
      validateConfig(config, { requireTelegram: false });
      await runTelegramTest(config);
      return;
    case "simulate":
      validateConfig(config, { requireTelegram: false });
      await createJobQueue(config, state).runSimulation(
        cli.prompt || "请只用一句中文回复：remote-codex 本地模拟链路正常。",
        cli.project || config.defaultProjectAlias,
        Boolean(cli.continueSession)
      );
      return;
    case "run":
      validateConfig(config, { requireTelegram: true });
      await createBot(config, state).start();
      return;
    default:
      throw new Error(`Unknown command: ${cli.command}`);
  }
}

if (require.main === module) {
  main().catch((error: any) => {
    console.error(error.stack || error.message || String(error));
    process.exitCode = 1;
  });
}
