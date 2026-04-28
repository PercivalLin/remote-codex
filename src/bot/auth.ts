import type { Config } from "../types";
import { text } from "../i18n";

export function isAuthorizedChat(config: Config, chatId: string): boolean {
  return config.allowedChatIds.has(String(chatId));
}

export function isAuthorizedUser(config: Config, userId: string): boolean {
  return config.allowedUserIds.size === 0 || config.allowedUserIds.has(String(userId));
}

export function unauthorizedChatMessage(config: Config, chatId: string): string {
  return text(
    config,
    `这个会话还没有授权。\n\nchat id: ${chatId}\n\n把它加入配置文件里的 telegram.allowedChatIds 后重启 bot。`,
    `This chat is not authorized yet.\n\nchat id: ${chatId}\n\nAdd it to telegram.allowedChatIds, then restart the bot.`
  );
}

export function unauthorizedUserMessage(config: Config, userId: string): string {
  return text(
    config,
    `这个 Telegram 用户还没有授权。\n\nuser id: ${userId}\n\n把它加入配置文件里的 telegram.allowedUserIds 后重启 bot，或清空该配置来只按 chat id 授权。`,
    `This Telegram user is not authorized yet.\n\nuser id: ${userId}\n\nAdd it to telegram.allowedUserIds, then restart the bot, or clear that setting to authorize by chat id only.`
  );
}
