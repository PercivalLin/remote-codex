import type { Config } from "../types";
import type { TelegramClient, TelegramIncomingFile } from "../telegram";
import type { StateStore } from "../state";
import { clampTelegramText, parseTask } from "../telegram";
import { prepareIncomingWorkspaceFile, resolveWorkspaceFile } from "../security";
import { formatBytes } from "../utils";
import { text } from "../i18n";

type EnqueueTask = (chatId: string, prompt: string, mode: "new" | "resume") => void;

export class WorkspaceFileTransfer {
  constructor(
    private readonly config: Config,
    private readonly telegram: TelegramClient,
    private readonly state: StateStore,
    private readonly enqueueTask: EnqueueTask
  ) {}

  async uploadWorkspaceDocument(chatId: string, requestedPath: string): Promise<void> {
    const project = this.state.getActiveProject(chatId);
    let file;
    try {
      file = resolveWorkspaceFile(project, requestedPath, this.config.telegramMaxUploadBytes);
    } catch (error: any) {
      await this.telegram.sendMessage(chatId, this.t(`无法上传：${error.message}\n\n发送 /upload 查看用法。`, `Cannot upload: ${error.message}\n\nSend /upload for usage.`));
      return;
    }
    const caption = clampTelegramText((this.config.language === "en" ? ["Remote Codex", `Workspace: ${project.alias}`, `File: ${file.relativePath}`] : ["Remote Codex", `工作区：${project.alias}`, `文件：${file.relativePath}`]).join("\n"), 900);
    try {
      await this.telegram.sendDocument(chatId, file.realPath, { filename: file.filename, caption });
    } catch (error: any) {
      console.error(`send document failed: ${error.message}`);
      await this.telegram.sendMessage(chatId, this.t(`上传失败：${error.message}`, `Upload failed: ${error.message}`));
      return;
    }
    await this.telegram.sendMessage(chatId, this.t(`已上传：${file.relativePath}\n大小：${formatBytes(file.size)}`, `Uploaded: ${file.relativePath}\nSize: ${formatBytes(file.size)}`));
  }

  async receiveTelegramFile(chatId: string, incomingFile: TelegramIncomingFile, captionText = ""): Promise<void> {
    const project = this.state.getActiveProject(chatId);
    if (incomingFile.size > 0 && incomingFile.size > this.config.telegramMaxUploadBytes) {
      await this.telegram.sendMessage(chatId, this.t(`文件太大：${formatBytes(incomingFile.size)}，上限是 ${formatBytes(this.config.telegramMaxUploadBytes)}。`, `File is too large: ${formatBytes(incomingFile.size)}. Limit: ${formatBytes(this.config.telegramMaxUploadBytes)}.`));
      return;
    }

    let target;
    try {
      target = prepareIncomingWorkspaceFile(project, incomingFile.filename);
    } catch (error: any) {
      await this.telegram.sendMessage(chatId, this.t(`无法准备接收文件：${error.message}`, `Cannot prepare incoming file: ${error.message}`));
      return;
    }

    try {
      await this.telegram.sendMessage(chatId, this.t(`正在接收 ${incomingFile.kind === "photo" ? "图片" : "文档"}：${incomingFile.filename}\n工作区：${project.alias}`, `Receiving ${incomingFile.kind === "photo" ? "photo" : "document"}: ${incomingFile.filename}\nWorkspace: ${project.alias}`));
      const fileInfo = await this.telegram.getFile(incomingFile.fileId);
      const fileSize = Number(fileInfo.file_size || incomingFile.size || 0);
      if (fileSize > 0 && fileSize > this.config.telegramMaxUploadBytes) {
        await this.telegram.sendMessage(chatId, this.t(`文件太大：${formatBytes(fileSize)}，上限是 ${formatBytes(this.config.telegramMaxUploadBytes)}。`, `File is too large: ${formatBytes(fileSize)}. Limit: ${formatBytes(this.config.telegramMaxUploadBytes)}.`));
        return;
      }
      const bytes = await this.telegram.downloadFile(fileInfo.file_path, target.realPath, this.config.telegramMaxUploadBytes, target.parentRealPath);
      await this.telegram.sendMessage(chatId, this.t([`已保存到当前工作区：${target.relativePath}`, `大小：${formatBytes(bytes)}`].join("\n"), [`Saved to current workspace: ${target.relativePath}`, `Size: ${formatBytes(bytes)}`].join("\n")));
    } catch (error: any) {
      console.error(`receive telegram file failed: ${error.message}`);
      await this.telegram.sendMessage(chatId, this.t(`接收文件失败：${error.message}`, `Failed to receive file: ${error.message}`));
      return;
    }

    const task = parseTask(captionText || "");
    if (!task.prompt || task.mode === "unknown") {
      await this.telegram.sendMessage(chatId, this.t(`需要 Codex 处理时，可以发送：\n/codex 请阅读 ${target.relativePath} 并总结重点`, `To ask Codex to process it, send:\n/codex Please read ${target.relativePath} and summarize the key points.`));
      return;
    }

    const prompt = this.config.language === "en"
      ? [task.prompt, "", `I just uploaded a file through Telegram. It was saved in the current workspace: ${target.relativePath}`, "Please read this file and handle it according to the request above."].join("\n")
      : [task.prompt, "", `我刚通过 Telegram 上传了一个文件，已保存到当前工作区：${target.relativePath}`, "请读取这个文件，并按照上面的要求处理。"].join("\n");
    if (prompt.length > this.config.maxPromptChars) {
      await this.telegram.sendMessage(chatId, this.t(`文件已保存，但 caption 任务太长：${prompt.length} 字符，当前上限是 ${this.config.maxPromptChars}。`, `File saved, but the caption task is too long: ${prompt.length} characters. Current limit: ${this.config.maxPromptChars}.`));
      return;
    }
    this.enqueueTask(chatId, prompt, task.mode);
  }

  async sendUploadHelp(chatId: string): Promise<void> {
    const project = this.state.getActiveProject(chatId);
    await this.telegram.sendMessage(
      chatId,
      this.config.language === "en"
        ? [
            "Send a workspace file to Telegram:",
            "/upload <relative-path>",
            "",
            "Receive Telegram files into the workspace:",
            "Send a document or photo directly to the bot.",
            "If you add a caption, Codex will process the saved file automatically.",
            "",
            `Current workspace: ${project.alias}`,
            `Path: ${project.workdir}`,
            "Inbox: remote-codex-inbox/",
            `File limit: ${formatBytes(this.config.telegramMaxUploadBytes)}`,
            "",
            "Safety: uploads only read from the current workspace; received files are also saved only inside the current workspace.",
          ].join("\n")
        : [
            "上传工作区文件到 Telegram：",
            "/upload <相对路径>",
            "",
            "接收 Telegram 文件到工作区：",
            "直接把文档或图片发给 bot。",
            "如果加 caption，文件保存后会自动让 Codex 处理。",
            "",
            `当前工作区：${project.alias}`,
            `路径：${project.workdir}`,
            `接收目录：remote-codex-inbox/`,
            `单文件上限：${formatBytes(this.config.telegramMaxUploadBytes)}`,
            "",
            "安全边界：只从当前工作区上传文件；接收文件也只保存到当前工作区内。",
          ].join("\n")
    );
  }

  private t(zh: string, en: string): string {
    return text(this.config, zh, en);
  }
}
