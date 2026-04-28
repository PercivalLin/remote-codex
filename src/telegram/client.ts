import path from "node:path";
import type { Config } from "../types";
import { clampTelegramText, splitTelegramText } from "./message";
import { downloadTelegramFile, postJsonViaProxy, postTelegramMultipart, telegramJsonTimeoutMs } from "./transport";
import type { MultipartFile, TelegramHttpResponse } from "./types";

export class TelegramClient {
  constructor(private readonly config: Config) {}

  async request(method: string, body: any): Promise<any> {
    const response = await this.postJson(`${this.apiBaseUrl()}/${method}`, body);
    const payload = response.payload;
    if (!response.ok || !payload?.ok) {
      const description = payload?.description || response.statusText;
      throw new Error(`Telegram ${method} failed: ${description}`);
    }
    return payload.result;
  }

  async multipart(method: string, fields: Record<string, any>, file: MultipartFile): Promise<any> {
    const response = await this.postMultipart(`${this.apiBaseUrl()}/${method}`, fields, file);
    const payload = response.payload;
    if (!response.ok || !payload?.ok) {
      const description = payload?.description || response.statusText;
      throw new Error(`Telegram ${method} failed: ${description}`);
    }
    return payload.result;
  }

  async sendMessage(chatId: string, text: string, options: any = {}): Promise<any[]> {
    const chunks = splitTelegramText(text);
    const messages = [];
    for (let index = 0; index < chunks.length; index += 1) {
      const body: any = { chat_id: chatId, text: chunks[index], disable_web_page_preview: true };
      if (options.reply_markup && index === chunks.length - 1) body.reply_markup = options.reply_markup;
      messages.push(await this.request("sendMessage", body));
    }
    return messages;
  }

  async sendDocument(chatId: string, filePath: string, options: { filename?: string; caption?: string } = {}): Promise<any> {
    const fields: Record<string, any> = { chat_id: chatId, disable_content_type_detection: true };
    if (options.caption) fields.caption = options.caption;
    return this.multipart("sendDocument", fields, {
      fieldName: "document",
      filePath,
      filename: options.filename || path.basename(filePath),
    });
  }

  getFile(fileId: string): Promise<any> {
    return this.request("getFile", { file_id: fileId });
  }

  downloadFile(filePath: string, destinationPath: string, maxBytes: number, expectedParentRealPath?: string): Promise<number> {
    return downloadTelegramFile(this.fileDownloadUrl(filePath), destinationPath, maxBytes, this.config, expectedParentRealPath);
  }

  editMessageText(chatId: string, messageId: number, text: string, options: any = {}): Promise<any> {
    return this.request("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: clampTelegramText(text, 3900),
      disable_web_page_preview: true,
      ...options,
    });
  }

  editMessageReplyMarkup(chatId: string, messageId: number, replyMarkup: any = null): Promise<any> {
    const body: any = { chat_id: chatId, message_id: messageId };
    if (replyMarkup) body.reply_markup = replyMarkup;
    return this.request("editMessageReplyMarkup", body);
  }

  answerCallbackQuery(callbackQueryId: string, text: string, showAlert = false): Promise<any> {
    return this.request("answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      text,
      show_alert: showAlert,
    });
  }

  async dropPendingUpdates(): Promise<number> {
    const updates = await this.request("getUpdates", {
      offset: -1,
      timeout: 0,
      allowed_updates: ["message", "callback_query"],
    });
    return updates.length > 0 ? updates[updates.length - 1].update_id + 1 : 0;
  }

  private apiBaseUrl(): string {
    return `https://api.telegram.org/bot${this.config.telegramToken}`;
  }

  private fileDownloadUrl(filePath: string): string {
    const encodedPath = String(filePath || "")
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    return `https://api.telegram.org/file/bot${this.config.telegramToken}/${encodedPath}`;
  }

  private async postJson(url: string, body: any): Promise<TelegramHttpResponse> {
    if (this.config.telegramProxyUrl) return postJsonViaProxy(url, body, this.config);
    const timeoutMs = telegramJsonTimeoutMs(body);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    timeout.unref();
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      return { ok: response.ok, status: response.status, statusText: response.statusText, payload };
    } catch (error: any) {
      if (error?.name === "AbortError") {
        throw new Error(`Telegram request timed out after ${Math.round(timeoutMs / 1000)}s.`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async postMultipart(url: string, fields: Record<string, any>, file: MultipartFile): Promise<TelegramHttpResponse> {
    return postTelegramMultipart(url, fields, file, this.config);
  }
}
