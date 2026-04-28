import type { AppServerMessage, Config, Job } from "./types";
import type { TelegramClient } from "./telegram";
import { buildApprovalResponse, isApprovalRequest } from "./security";
import { text } from "./i18n";
import type { PendingApproval } from "./approvals/types";
import { formatApprovalRequest } from "./approvals/format";
import { makeApprovalKey, parseApprovalCallbackData } from "./approvals/key";

export { formatApprovalRequest } from "./approvals/format";

export class ApprovalManager {
  private pendingApprovals = new Map<string, PendingApproval>();

  constructor(private readonly config: Config, private readonly telegram: TelegramClient) {}

  handleAppServerRequest(job: Job, message: AppServerMessage): Promise<any> {
    if (!isApprovalRequest(message.method || "")) {
      return Promise.reject(new Error(`Unsupported app-server request from Codex: ${message.method}`));
    }
    if (!job.chatId || !this.config.telegramToken) {
      return Promise.resolve(buildApprovalResponse({ method: message.method || "", params: {} }, "decline"));
    }
    return this.requestTelegramApproval(job, message);
  }

  async handleCallbackQuery(callbackQuery: any, isAuthorizedChat: (chatId: string) => boolean, isAuthorizedUser: (userId: string) => boolean): Promise<boolean> {
    const callbackId = callbackQuery.id;
    const data = String(callbackQuery.data || "");
    const chatId = String(callbackQuery.message?.chat?.id || "");
    const userId = String(callbackQuery.from?.id || "");
    const parsed = parseApprovalCallbackData(data);
    if (!parsed) return false;
    const pending = this.pendingApprovals.get(parsed.approvalKey);
    if (!pending) {
      await this.telegram.answerCallbackQuery(callbackId, this.t("这个审批已经过期。", "This approval has expired."), true);
      return true;
    }
    if (!isAuthorizedChat(chatId) || chatId !== pending.chatId) {
      await this.telegram.answerCallbackQuery(callbackId, this.t("这个审批不属于当前会话。", "This approval does not belong to this chat."), true);
      return true;
    }
    if (!isAuthorizedUser(userId)) {
      await this.telegram.answerCallbackQuery(callbackId, this.t("这个 Telegram 用户无权审批。", "This Telegram user is not allowed to approve."), true);
      return true;
    }
    if (!["accept", "decline", "cancel"].includes(parsed.action)) {
      await this.telegram.answerCallbackQuery(callbackId, this.t("未知审批动作。", "Unknown approval action."), true);
      return true;
    }
    this.pendingApprovals.delete(parsed.approvalKey);
    clearTimeout(pending.timeout);
    pending.resolve(buildApprovalResponse(pending, parsed.action));
    const label = parsed.action === "accept" ? this.t("已允许一次", "Allowed once") : parsed.action === "cancel" ? this.t("已取消", "Canceled") : this.t("已拒绝", "Denied");
    await this.telegram.answerCallbackQuery(callbackId, label);
    await this.markApprovalMessageResolved(pending, label);
    return true;
  }

  cancelPendingApprovalsForJob(job: Job, label: string): void {
    for (const pending of Array.from(this.pendingApprovals.values())) {
      if (pending.job !== job) continue;
      this.pendingApprovals.delete(pending.key);
      clearTimeout(pending.timeout);
      pending.resolve(buildApprovalResponse(pending, "decline"));
      this.markApprovalMessageResolved(pending, label).catch((error: any) => {
        console.error(`approval cancel update failed: ${error.message}`);
      });
    }
  }

  private async requestTelegramApproval(job: Job, message: AppServerMessage): Promise<any> {
    const approvalKey = makeApprovalKey();
    const approvalText = formatApprovalRequest(job, message, this.config.language);
    const replyMarkup = {
      inline_keyboard: [
        [
          { text: this.t("允许一次", "Allow once"), callback_data: `rca:${approvalKey}:accept` },
          { text: this.t("拒绝", "Deny"), callback_data: `rca:${approvalKey}:decline` },
        ],
        [{ text: this.t("取消这次请求", "Cancel this request"), callback_data: `rca:${approvalKey}:cancel` }],
      ],
    };
    let sentMessages;
    try {
      sentMessages = await this.telegram.sendMessage(job.chatId!, approvalText, { reply_markup: replyMarkup });
    } catch (error: any) {
      console.error(`approval request could not be sent to Telegram; denying request: ${error.message}`);
      return buildApprovalResponse({ method: message.method || "", params: message.params || {} }, "decline");
    }
    const approvalMessage = sentMessages[sentMessages.length - 1];
    return new Promise((resolve) => {
      const pending: PendingApproval = {
        key: approvalKey,
        job,
        chatId: job.chatId!,
        method: message.method || "",
        params: message.params || {},
        messageId: approvalMessage?.message_id,
        resolve,
        timeout: setTimeout(() => {
          this.pendingApprovals.delete(approvalKey);
          resolve(buildApprovalResponse(pending, "decline"));
          this.markApprovalMessageResolved(pending, this.t("审批超时，已自动拒绝", "Approval timed out and was denied automatically")).catch((error: any) => {
            console.error(`approval timeout update failed: ${error.message}`);
          });
        }, this.config.approvalTimeoutMs),
      };
      pending.timeout.unref();
      this.pendingApprovals.set(approvalKey, pending);
    });
  }

  private async markApprovalMessageResolved(pending: PendingApproval, label: string): Promise<void> {
    if (!pending.messageId) return;
    const body = `${formatApprovalRequest(pending.job, { method: pending.method, params: pending.params }, this.config.language)}\n\n${this.t("结果", "Result")}: ${label}`;
    await this.telegram.editMessageText(pending.chatId, pending.messageId, body).catch((error: any) => {
      if (!/message is not modified/i.test(error.message)) throw error;
    });
    await this.telegram.editMessageReplyMarkup(pending.chatId, pending.messageId, null).catch((error: any) => {
      if (!/message is not modified/i.test(error.message)) throw error;
    });
  }

  private t(zh: string, en: string): string {
    return text(this.config, zh, en);
  }
}
