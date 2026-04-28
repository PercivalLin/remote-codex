import type { Config } from "../types";
import type { TelegramClient } from "../telegram";
import type { StateStore } from "../state";
import { loadConfig, loadConfigFile, validateConfig, writeConfigFile } from "../config";
import { text } from "../i18n";
import { cleanupCreatedWorkspace, mutateWorkspaceConfig, prepareWorkspaceFilesystem } from "../workspaces";
import {
  buildCurrentWorkspaceMessage,
  buildWorkspaceListMessage,
  buildWorkspaceManagementDisabledMessage,
  buildWorkspaceMutationFailureMessage,
} from "./workspace-messages";

export async function sendWorkspaces(config: Config, telegram: TelegramClient, state: StateStore, chatId: string): Promise<void> {
  await telegram.sendMessage(chatId, buildWorkspaceListMessage(config, state, chatId));
}

export async function sendCurrentProject(config: Config, telegram: TelegramClient, state: StateStore, chatId: string): Promise<void> {
  await telegram.sendMessage(chatId, buildCurrentWorkspaceMessage(config, state, chatId));
}

export async function switchWorkspace(config: Config, telegram: TelegramClient, state: StateStore, chatId: string, alias: string): Promise<void> {
  if (!alias) return sendWorkspaces(config, telegram, state, chatId);
  const project = state.getProjectByAlias(alias);
  if (!project) {
    await telegram.sendMessage(chatId, text(config, `未知工作区：${alias}\n发送 /workspaces 查看白名单。`, `Unknown workspace: ${alias}\nSend /workspaces to see the allowlist.`));
    return;
  }
  try {
    state.setActiveProject(chatId, project.alias);
  } catch (error: any) {
    console.error(`failed to save workspace state: ${error.message}`);
    await telegram.sendMessage(
      chatId,
      text(
        config,
        `已切换到工作区：${project.alias}\n路径：${project.workdir}\n\n注意：状态保存失败，重启后可能不会保留这次选择。`,
        `Switched to workspace: ${project.alias}\nPath: ${project.workdir}\n\nWarning: state save failed, so this selection may not survive restart.`
      )
    );
    return;
  }
  await telegram.sendMessage(chatId, text(config, `已切换到工作区：${project.alias}\n路径：${project.workdir}`, `Switched to workspace: ${project.alias}\nPath: ${project.workdir}`));
}

export async function handleWorkspaceMutation(
  config: Config,
  telegram: TelegramClient,
  state: StateStore,
  chatId: string,
  action: string,
  args: string[]
): Promise<void> {
  if (!config.allowTelegramWorkspaceManagement) {
    await telegram.sendMessage(chatId, buildWorkspaceManagementDisabledMessage(config));
    return;
  }

  try {
    const fileConfig = loadConfigFile(config.configPath);
    validateConfig(loadConfig(fileConfig, config.configPath), { requireTelegram: false });
    const result = mutateWorkspaceConfig(fileConfig, config.configPath, action, args);
    const createdPath = prepareWorkspaceFilesystem(result.createPath);
    const nextConfig = loadConfig(result.config, config.configPath);
    try {
      validateConfig(nextConfig, { requireTelegram: false });
      writeConfigFile(config.configPath, result.config);
    } catch (error) {
      cleanupCreatedWorkspace(createdPath);
      throw error;
    }
    replaceWorkspaceRuntimeConfig(config, nextConfig);
    const project = state.getProjectByAlias(args[0])!;
    const mutationMessage = text(
      config,
      `${action === "create" ? "已创建" : "已加入"}工作区：${project.alias}\n路径：${project.workdir}`,
      result.message
    );
    let switchMessage = text(config, `已切换到工作区：${project.alias}\n路径：${project.workdir}`, `Switched to workspace: ${project.alias}\nPath: ${project.workdir}`);
    try {
      state.setActiveProject(chatId, args[0]);
    } catch (error: any) {
      console.error(`failed to save workspace state: ${error.message}`);
      switchMessage = text(
        config,
        `已加入工作区：${project.alias}\n路径：${project.workdir}\n\n注意：状态保存失败，请稍后用 /workspace ${project.alias} 再切换一次。`,
        `Added workspace: ${project.alias}\nPath: ${project.workdir}\n\nWarning: state save failed. Please run /workspace ${project.alias} again later.`
      );
    }
    await telegram.sendMessage(chatId, `${mutationMessage}\n${switchMessage}`);
  } catch (error: any) {
    await telegram.sendMessage(chatId, buildWorkspaceMutationFailureMessage(config, error.message));
  }
}

function replaceWorkspaceRuntimeConfig(config: Config, nextConfig: Config): void {
  config.language = nextConfig.language;
  config.workdir = nextConfig.workdir;
  config.defaultProjectAlias = nextConfig.defaultProjectAlias;
  config.projects.clear();
  for (const [alias, project] of nextConfig.projects) {
    config.projects.set(alias, project);
  }
}
