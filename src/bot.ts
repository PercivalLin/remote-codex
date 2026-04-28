import type { Config } from "./types";
import type { TelegramClient } from "./telegram";
import type { StateStore } from "./state";
import type { JobQueue } from "./jobs";
import type { ApprovalManager } from "./approvals";
import { text } from "./i18n";
import { extractIncomingFile, extractText, parseTask, stripBotName } from "./telegram";
import { sleep } from "./utils";
import { buildHelpMessage } from "./bot/help";
import {
  parseTelegramWorkspaceMutation,
} from "./bot/workspace-messages";
import { isAuthorizedChat, isAuthorizedUser, unauthorizedChatMessage, unauthorizedUserMessage } from "./bot/auth";
import { logBotStartup } from "./bot/startup";
import { handleWorkspaceMutation, sendCurrentProject, sendWorkspaces, switchWorkspace } from "./bot/workspace-runtime";

export class RemoteCodexBot {
  private updateOffset = 0;

  constructor(
    private readonly config: Config,
    private readonly telegram: TelegramClient,
    private readonly state: StateStore,
    private readonly jobs: JobQueue,
    private readonly approvals: ApprovalManager
  ) {}

  async start(): Promise<void> {
    logBotStartup(this.config, this.state);
    if (this.config.dropPendingUpdates) {
      const offset = await this.telegram.dropPendingUpdates();
      if (offset > 0) {
        this.updateOffset = offset;
        console.log(`dropped pending Telegram updates through ${offset - 1}`);
      }
    }
    while (true) {
      try {
        const updates = await this.telegram.request("getUpdates", {
          offset: this.updateOffset,
          timeout: this.config.pollTimeoutSeconds,
          allowed_updates: ["message", "callback_query"],
        });
        for (const update of updates) {
          this.updateOffset = Math.max(this.updateOffset, update.update_id + 1);
          await this.handleUpdate(update);
        }
      } catch (error: any) {
        console.error(`poll error: ${error.message}`);
        await sleep(3000);
      }
    }
  }

  async handleUpdate(update: any): Promise<void> {
    if (update.callback_query) {
      const handled = await this.approvals.handleCallbackQuery(
        update.callback_query,
        (chatId) => isAuthorizedChat(this.config, chatId),
        (userId) => isAuthorizedUser(this.config, userId)
      );
      if (!handled) await this.telegram.answerCallbackQuery(update.callback_query.id, this.t("未知操作。", "Unknown action."));
      return;
    }
    const message = update.message;
    if (!message || !message.chat) return;
    const chatId = String(message.chat.id);
    const userId = String(message.from?.id || "");
    const text = extractText(message);
    const commandText = stripBotName(text);
    if (commandText === "/id") {
      await this.telegram.sendMessage(chatId, `chat id: ${chatId}${userId ? `\nuser id: ${userId}` : ""}`);
      return;
    }
    if (!isAuthorizedChat(this.config, chatId)) {
      await this.telegram.sendMessage(chatId, unauthorizedChatMessage(this.config, chatId));
      return;
    }
    if (!isAuthorizedUser(this.config, userId)) {
      await this.telegram.sendMessage(chatId, unauthorizedUserMessage(this.config, userId));
      return;
    }
    const incomingFile = extractIncomingFile(message);
    if (incomingFile) return this.jobs.receiveTelegramFile(chatId, incomingFile, commandText);
    if (!text) {
      await this.telegram.sendMessage(chatId, this.t("我可以处理文字消息，也可以接收文档或图片。发送 /help 查看用法。", "I can handle text messages and receive documents or photos. Send /help for usage."));
      return;
    }
    if (commandText === "/start" || commandText === "/help") return this.sendHelp(chatId);
    if (commandText === "/status") return this.jobs.sendStatus(chatId);
    if (commandText === "/cancel") return this.jobs.cancelCurrentJob(chatId);
    if (commandText === "/approval") return this.jobs.sendApprovalInfo(chatId);
    if (commandText === "/upload" || commandText === "/sendfile") return this.jobs.sendUploadHelp(chatId);
    if (commandText.startsWith("/upload ")) return this.jobs.uploadWorkspaceDocument(chatId, commandText.slice("/upload ".length).trim());
    if (commandText.startsWith("/sendfile ")) return this.jobs.uploadWorkspaceDocument(chatId, commandText.slice("/sendfile ".length).trim());
    const workspaceMutation = parseTelegramWorkspaceMutation(commandText);
    if (workspaceMutation) return handleWorkspaceMutation(this.config, this.telegram, this.state, chatId, workspaceMutation.action, workspaceMutation.args);
    if (["/projects", "/project", "/workspaces", "/workspace"].includes(commandText)) return sendWorkspaces(this.config, this.telegram, this.state, chatId);
    if (commandText.startsWith("/project ")) return switchWorkspace(this.config, this.telegram, this.state, chatId, commandText.slice("/project ".length).trim());
    if (commandText.startsWith("/workspace ")) return switchWorkspace(this.config, this.telegram, this.state, chatId, commandText.slice("/workspace ".length).trim());
    if (commandText === "/where") return sendCurrentProject(this.config, this.telegram, this.state, chatId);

    const task = parseTask(text);
    if (!task.prompt) return this.sendHelp(chatId);
    if (task.prompt.length > this.config.maxPromptChars) {
      await this.telegram.sendMessage(
        chatId,
        this.t(
          `这条消息太长了：${task.prompt.length} 字符，当前上限是 ${this.config.maxPromptChars}。`,
          `This message is too long: ${task.prompt.length} characters. Current limit: ${this.config.maxPromptChars}.`
        )
      );
      return;
    }
    if (task.mode === "unknown") return this.sendHelp(chatId);
    this.jobs.enqueue(chatId, task.prompt, task.mode);
  }

  private async sendHelp(chatId: string): Promise<void> {
    await this.telegram.sendMessage(chatId, buildHelpMessage(this.config));
  }

  private t(zh: string, en: string): string {
    return text(this.config, zh, en);
  }
}
