import type { Config, Job } from "../types";
import type { TelegramClient } from "../telegram";
import { clampTelegramText } from "../telegram";
import { text } from "../i18n";

export class TelegramStreamPreview {
  private enabled: boolean;
  private buffer = "";
  private messageId: number | null = null;
  private lastFlushAt = 0;
  private timer: NodeJS.Timeout | null = null;
  private flushing = false;
  private finished = false;

  constructor(private readonly config: Config, private readonly telegram: TelegramClient, private readonly job: Job) {
    this.enabled = Boolean(job.chatId) && Boolean(config.telegramToken) && config.telegramStream && config.executor === "app-server";
  }

  append(delta: string): void {
    if (!this.enabled || this.finished || !delta) return;
    this.buffer += delta;
    this.scheduleFlush(false);
  }

  async finish(status: string): Promise<void> {
    if (!this.enabled || this.finished) return;
    this.finished = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.buffer.trim()) return;
    await this.write(this.format(status || "完成"));
  }

  async finishWithResult(header: string, finalText: string): Promise<boolean> {
    if (!this.enabled || this.finished) return false;
    const body = finalText || text(this.config, "(没有收到 Codex 输出)", "(No Codex output received)");
    const output = `${header}\n\n${body}`;
    if (output.length > 3900) return false;
    this.finished = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.messageId && !this.buffer.trim()) return false;
    await this.write(output);
    return Boolean(this.messageId);
  }

  private scheduleFlush(force: boolean): void {
    if (this.timer) return;
    const elapsed = Date.now() - this.lastFlushAt;
    const delay = force ? 0 : Math.max(0, this.config.telegramStreamIntervalMs - elapsed);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush(force).catch((error: any) => console.error(`telegram stream update failed: ${error.message}`));
    }, delay);
    this.timer.unref();
  }

  private async flush(force: boolean): Promise<void> {
    if (!this.enabled || this.flushing || (!force && !this.buffer.trim())) return;
    this.flushing = true;
    try {
      await this.write(this.format(force ? text(this.config, "更新中", "updating") : text(this.config, "生成中", "generating")));
      this.lastFlushAt = Date.now();
    } finally {
      this.flushing = false;
    }
  }

  private async write(text: string): Promise<void> {
    if (!this.messageId) {
      const messages = await this.telegram.sendMessage(this.job.chatId!, text);
      this.messageId = messages[messages.length - 1]?.message_id || null;
      return;
    }
    await this.telegram.editMessageText(this.job.chatId!, this.messageId, text).catch((error: any) => {
      if (!/message is not modified/i.test(error.message)) throw error;
    });
  }

  private format(status: string): string {
    const previewText = clampTelegramText(this.buffer.trim(), 3200);
    return this.config.language === "en"
      ? [`#${this.job.id} Codex output preview (${status})`, "The final answer will be sent after the task ends.", "", previewText || "(waiting for output...)"].join("\n")
      : [`#${this.job.id} Codex 输出预览（${status}）`, "任务结束后会整理为最终结果。", "", previewText || "(等待输出...)"].join("\n");
  }
}
