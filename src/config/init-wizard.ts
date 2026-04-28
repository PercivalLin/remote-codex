import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { detectDefaultCodexBin, expandHome } from "../utils";
import { buildConfigFile } from "./build";
import { loadConfigFile, writeConfigFile } from "./io";
import { defaultStatePathForConfigPath } from "./paths";
import { loadConfig, validateConfig } from "./runtime";
import { normalizeLanguage, normalizeProxyUrl } from "./parse";
import { readExistingSettings } from "./existing-settings";
import { initText } from "./init-text";
import { ask } from "./prompt";

export async function runInitWizard(configPath: string): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("init requires an interactive terminal.");
  }

  const existingFile = loadConfigFile(configPath, { allowInvalid: true });
  const existing = readExistingSettings(existingFile);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    console.log("Remote Codex init\n");
    const language = normalizeLanguage(await ask(rl, "Language / 语言 (zh/en)", { defaultValue: existing.language || "en" }));
    const text = initText(language);
    console.log(`\n${text.writes(configPath)}\n`);
    if (fs.existsSync(configPath)) {
      const overwrite = await ask(rl, text.overwrite, { defaultValue: "n", showDefault: false });
      if (!/^y(es)?$/i.test(overwrite.trim())) {
        console.log(text.kept(configPath));
        return;
      }
      console.log("");
    }
    const telegramToken = await ask(rl, text.telegramToken, { defaultValue: existing.telegramToken || "", secret: true, configuredLabel: text.configured });
    const allowedChatIds = await ask(rl, text.allowedChatIds, { defaultValue: existing.allowedChatIds || "" });
    const allowedUserIds = await ask(rl, text.allowedUserIds, { defaultValue: existing.allowedUserIds || "" });
    const allowWorkspaceManagement = await ask(rl, text.allowWorkspaceManagement, { defaultValue: existing.allowWorkspaceManagement || "false" });
    const telegramProxyUrl = await ask(rl, text.telegramProxyUrl, {
      defaultValue: existing.telegramProxyUrl || "",
      transform: normalizeProxyUrl,
    });
    const proxyTlsRejectUnauthorized = telegramProxyUrl
      ? await ask(rl, text.proxyTlsRejectUnauthorized, { defaultValue: existing.proxyTlsRejectUnauthorized || "true" })
      : "true";
    const defaultWorkdir = await ask(rl, text.defaultWorkdir, {
      defaultValue: existing.workdir || process.cwd(),
      showDefault: Boolean(existing.workdir),
      transform: (value: string) => path.resolve(expandHome(value)),
    });
    const extraProjects = await ask(rl, text.extraProjects, { defaultValue: existing.projects || "" });
    const defaultProject = await ask(rl, text.defaultProject, { defaultValue: existing.defaultProject || "default" });
    const codexBin = await ask(rl, text.codexBin, {
      defaultValue: existing.codexBin || detectDefaultCodexBin(),
      transform: expandHome,
    });
    const autoOpenApp = await ask(rl, text.autoOpenApp, { defaultValue: existing.autoOpenApp || "true" });
    const approvalPolicy = await ask(rl, text.approvalPolicy, { defaultValue: existing.approvalPolicy || "never" });
    const telegramStream = await ask(rl, text.telegramStream, { defaultValue: existing.telegramStream || "true" });
    const sandbox = await ask(rl, text.sandbox, { defaultValue: existing.sandbox || "workspace-write" });

    const config = buildConfigFile({
      language,
      telegramToken,
      allowedChatIds,
      allowedUserIds,
      allowWorkspaceManagement,
      telegramProxyUrl,
      proxyTlsRejectUnauthorized,
      defaultWorkdir,
      extraProjects,
      defaultProject,
      statePath: existing.statePath || defaultStatePathForConfigPath(configPath),
      codexBin,
      autoOpenApp,
      approvalPolicy,
      approvalTimeoutMs: existing.approvalTimeoutMs || "600000",
      telegramStream,
      telegramStreamIntervalMs: existing.telegramStreamIntervalMs || "3000",
      telegramMaxUploadBytes: existing.telegramMaxUploadBytes || String(45 * 1024 * 1024),
      sandbox,
      codexModel: existing.codexModel || "",
      maxRunMs: existing.maxRunMs || "1800000",
      pollTimeoutSeconds: existing.pollTimeoutSeconds || "25",
      dropPendingUpdates: existing.dropPendingUpdates || "true",
      maxPromptChars: existing.maxPromptChars || "12000",
    });
    validateConfig(loadConfig(config, configPath), { requireTelegram: false });
    writeConfigFile(configPath, config);
    console.log(`\n${text.wrote(configPath)}`);
  } finally {
    rl.close();
  }
}
