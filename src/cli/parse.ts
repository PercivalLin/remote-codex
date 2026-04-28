import type { CliOptions } from "../types";

export function parseCliArgs(argv: string[]): CliOptions {
  const result: CliOptions = { command: "run", prompt: "" };
  const promptParts: string[] = [];
  let commandSeen = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      result.help = true;
      continue;
    }
    if (arg === "--config") {
      result.configPath = argv[++index] || "";
      continue;
    }
    if (arg === "--workspace" || arg === "--project") {
      result.project = argv[++index] || "";
      continue;
    }
    if (arg === "--continue") {
      result.continueSession = true;
      continue;
    }
    if (arg === "--node-bin") {
      result.nodeBin = argv[++index] || "";
      continue;
    }
    if (arg === "--tail" || arg === "-n") {
      result.tailLines = Number.parseInt(argv[++index] || "", 10);
      continue;
    }
    if (!commandSeen && isLegacyCommandFlag(arg)) {
      result.command = legacyCommandForFlag(arg);
      commandSeen = true;
      continue;
    }
    if (!commandSeen && isCommand(arg)) {
      result.command = arg;
      commandSeen = true;
      continue;
    }
    if (commandSeen && !arg.startsWith("-")) {
      if (appendCommandArg(result, arg)) continue;
    }
    promptParts.push(arg);
  }

  result.prompt = promptParts.join(" ").trim();
  return result;
}

function appendCommandArg(result: CliOptions, arg: string): boolean {
  if (result.command === "service" && !result.serviceAction) {
    result.serviceAction = arg;
    return true;
  }
  if (result.command === "config" && !result.configAction) {
    result.configAction = arg;
    return true;
  }
  if (result.command === "config") {
    if (!result.configArgs) result.configArgs = [];
    result.configArgs.push(arg);
    return true;
  }
  if (result.command === "logs" && !result.logsTarget) {
    result.logsTarget = arg;
    return true;
  }
  if (result.command === "workspaces") {
    if (!result.workspacesAction) {
      result.workspacesAction = arg;
    } else {
      if (!result.workspacesArgs) result.workspacesArgs = [];
      result.workspacesArgs.push(arg);
    }
    return true;
  }
  return false;
}

function isCommand(value: string): boolean {
  return ["init", "run", "doctor", "telegram-test", "workspaces", "simulate", "service", "config", "logs", "help"].includes(value);
}

function isLegacyCommandFlag(value: string): boolean {
  return ["--init", "--doctor", "--telegram-test", "--simulate", "--list-workspaces"].includes(value);
}

function legacyCommandForFlag(value: string): string {
  switch (value) {
    case "--init":
      return "init";
    case "--doctor":
      return "doctor";
    case "--telegram-test":
      return "telegram-test";
    case "--simulate":
      return "simulate";
    case "--list-workspaces":
      return "workspaces";
    default:
      return "run";
  }
}
