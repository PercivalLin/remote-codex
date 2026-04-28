import type { Config, Job } from "./types";
import type { TelegramClient } from "./telegram";
import type { CodexRunner } from "./codex";
import type { ApprovalManager } from "./approvals";
import { StateStore } from "./state";
import type { TelegramIncomingFile } from "./telegram";
import { formatDuration, makeJobId } from "./utils";
import { describeApprovalPolicy } from "./config";
import { text } from "./i18n";
import { WorkspaceFileTransfer } from "./jobs/file-transfer";
import { TelegramStreamPreview } from "./jobs/stream-preview";

export class JobQueue {
  private currentJob: Job | null = null;
  private queue: Job[] = [];
  private readonly fileTransfer: WorkspaceFileTransfer;

  constructor(
    private readonly config: Config,
    private readonly telegram: TelegramClient,
    private readonly state: StateStore,
    private readonly runner: CodexRunner,
    private readonly approvals: ApprovalManager
  ) {
    this.fileTransfer = new WorkspaceFileTransfer(config, telegram, state, (chatId, prompt, mode) => this.enqueue(chatId, prompt, mode));
  }

  enqueue(chatId: string, prompt: string, mode: "new" | "resume"): void {
    const job: Job = { id: makeJobId(), chatId, prompt, mode, project: this.state.getActiveProject(chatId), createdAt: new Date() };
    if (this.currentJob) {
      this.queue.push(job);
      console.log(`job queued id=${job.id} chat=${chatId} mode=${job.mode} workspace=${job.project.alias} queue=${this.queue.length}`);
      this.telegram
        .sendMessage(
          chatId,
          this.t(
            `已加入队列：#${job.id}\n工作区：${job.project.alias}\n前面还有 ${this.queue.length} 个任务。`,
            `Queued: #${job.id}\nWorkspace: ${job.project.alias}\n${this.queue.length} task(s) ahead.`
          )
        )
        .catch((error: any) => console.error(`send queue message failed: ${error.message}`));
      return;
    }
    this.runJob(job).catch((error: any) => console.error(`job failed outside runner: ${error.stack || error.message}`));
  }

  async runSimulation(prompt: string, projectAlias: string, continueSession: boolean): Promise<void> {
    const project = this.state.getProjectByAlias(projectAlias || this.config.defaultProjectAlias);
    if (!project) throw new Error(`Unknown workspace alias: ${projectAlias}`);
    const job: Job = { id: "simulate", prompt, mode: continueSession ? "resume" : "new", project, createdAt: new Date() };
    console.log(`simulate mode started. workspace=${project.alias}`);
    console.log(`workdir=${project.workdir}`);
    console.log(`executor=${this.config.executor}`);
    console.log(`prompt=${prompt}\n`);
    const result = await this.runner.execute(job, {
      onServerRequest: (message) => this.approvals.handleAppServerRequest(job, message),
    });
    console.log(`${result.header}\n\n${result.finalText || this.t("(没有收到 Codex 输出)", "(No Codex output received)")}`);
    if (result.timedOut) process.exitCode = 124;
    else if (result.code !== 0) process.exitCode = result.code || 1;
  }

  async cancelCurrentJob(chatId: string): Promise<void> {
    if (!this.currentJob) return this.telegram.sendMessage(chatId, this.t("当前没有正在执行的任务。", "No task is currently running.")).then(() => undefined);
    if (this.currentJob.chatId && this.currentJob.chatId !== chatId) {
      await this.telegram.sendMessage(chatId, this.t("当前正在执行的是另一个 Telegram 会话的任务，不能从这里取消。发送 /status 可以查看你的等待状态。", "Another Telegram chat owns the currently running task, so it cannot be canceled here. Send /status to see your waiting status."));
      return;
    }
    if (typeof this.currentJob.cancel === "function") await this.currentJob.cancel();
    else this.currentJob.child?.kill("SIGTERM");
    await this.telegram.sendMessage(chatId, this.t(`已请求停止 #${this.currentJob.id}。`, `Requested stop for #${this.currentJob.id}.`));
  }

  async sendStatus(chatId: string): Promise<void> {
    const waitingCount = this.queue.length;
    const waitingForChat = this.queue.filter((job) => job.chatId === chatId).length;
    if (!this.currentJob) {
      const active = this.state.getActiveProject(chatId);
      await this.telegram.sendMessage(
        chatId,
        this.config.language === "en"
          ? ["Status: idle", `Current workspace: ${active.alias}`, `Your waiting tasks: ${waitingForChat}`, `Total queue: ${waitingCount} task(s)`].join("\n")
          : ["当前状态：空闲", `当前工作区：${active.alias}`, `你的等待任务：${waitingForChat} 个`, `全部等待队列：${waitingCount} 个任务`].join("\n")
      );
      return;
    }
    const elapsed = formatDuration(Date.now() - this.currentJob.createdAt.getTime());
    if (this.currentJob.chatId && this.currentJob.chatId !== chatId) {
      await this.telegram.sendMessage(
        chatId,
        this.config.language === "en"
          ? ["Status: busy", "Another Telegram chat is running a task.", `Elapsed: ${elapsed}`, `Your waiting tasks: ${waitingForChat}`, `Total queue: ${waitingCount} task(s)`].join("\n")
          : ["当前状态：忙碌", "正在执行另一个 Telegram 会话的任务。", `已运行：${elapsed}`, `你的等待任务：${waitingForChat} 个`, `全部等待队列：${waitingCount} 个任务`].join("\n")
      );
      return;
    }
    const appLine = this.currentJob.threadId ? `\nCodex App: codex://threads/${this.currentJob.threadId}` : "";
    await this.telegram.sendMessage(
      chatId,
      (this.config.language === "en"
        ? ["Status: running", `Current task: #${this.currentJob.id}`, `Elapsed: ${elapsed}`, `Workspace: ${this.currentJob.project.alias}`, `Your waiting tasks: ${waitingForChat}`, `Total queue: ${waitingCount} task(s)`, appLine.trim()]
        : ["当前状态：正在执行", `当前任务：#${this.currentJob.id}`, `已运行：${elapsed}`, `工作区：${this.currentJob.project.alias}`, `你的等待任务：${waitingForChat} 个`, `全部等待队列：${waitingCount} 个任务`, appLine.trim()])
        .filter(Boolean)
        .join("\n")
    );
  }

  async uploadWorkspaceDocument(chatId: string, requestedPath: string): Promise<void> {
    await this.fileTransfer.uploadWorkspaceDocument(chatId, requestedPath);
  }

  async receiveTelegramFile(chatId: string, incomingFile: TelegramIncomingFile, captionText = ""): Promise<void> {
    await this.fileTransfer.receiveTelegramFile(chatId, incomingFile, captionText);
  }

  async sendUploadHelp(chatId: string): Promise<void> {
    await this.fileTransfer.sendUploadHelp(chatId);
  }

  async sendApprovalInfo(chatId: string): Promise<void> {
    await this.telegram.sendMessage(
      chatId,
      this.config.language === "en"
        ? [
            `Current approval policy: ${this.config.approvalPolicy}`,
            describeApprovalPolicy(this.config.approvalPolicy, this.config.language),
            "",
            "To approve command, file-change, or permission requests with Telegram buttons, set codex.approvalPolicy to on-request and restart the service.",
            "Telegram approvals only allow one request at a time. Timeouts are denied automatically, and no permanent rules or session-wide grants are written.",
          ].join("\n")
        : [
            `当前审批策略：${this.config.approvalPolicy}`,
            describeApprovalPolicy(this.config.approvalPolicy, this.config.language),
            "",
            "要把命令、文件修改或额外权限请求发回 Telegram 按钮审批，把配置里的 codex.approvalPolicy 设为 on-request 后重启服务。",
            "Telegram 审批只会允许单次请求，超时会自动拒绝；不会写入永久命令规则或整场会话授权。",
          ].join("\n")
    );
  }

  private async runJob(job: Job): Promise<void> {
    this.currentJob = job;
    console.log(`job started id=${job.id} chat=${job.chatId} mode=${job.mode} workspace=${job.project.alias} workdir=${job.project.workdir}`);
    await this.telegram.sendMessage(job.chatId!, this.t(`开始执行 #${job.id} (${job.mode === "resume" ? "continue" : "codex"})\n工作区：${job.project.alias}\n路径：${job.project.workdir}`, `Starting #${job.id} (${job.mode === "resume" ? "continue" : "codex"})\nWorkspace: ${job.project.alias}\nPath: ${job.project.workdir}`));
    const streamPreview = new TelegramStreamPreview(this.config, this.telegram, job);
    try {
      const result = await this.runner.execute(job, {
        onDelta: (delta) => streamPreview.append(delta),
        onThreadStarted: async ({ appLink, resumed }) => {
          await this.telegram.sendMessage(job.chatId!, [`#${job.id} ${this.t(resumed ? "已续接" : "已创建", resumed ? "resumed" : "created")} Codex App ${this.t("线程：", "thread:")}`, appLink].join("\n"));
        },
        onServerRequest: (message) => this.approvals.handleAppServerRequest(job, message),
      });
      console.log(`job finished id=${job.id} code=${result.code} timedOut=${result.timedOut} thread=${result.threadId || ""} finalChars=${String(result.finalText || "").length}`);
      const delivered = await streamPreview.finishWithResult(result.header, result.finalText).catch((error: any) => {
        console.error(`stream preview finish failed: ${error.message}`);
        return false;
      });
      if (!delivered) {
        await streamPreview.finish(result.code === 0 ? this.t("完成", "done") : this.t("失败", "failed")).catch((error: any) => console.error(`stream preview finish failed: ${error.message}`));
        await this.telegram.sendMessage(job.chatId!, `${result.header}\n\n${result.finalText || this.t("(没有收到 Codex 输出)", "(No Codex output received)")}`);
      }
    } catch (error: any) {
      console.error(`job failed id=${job.id}: ${error.stack || error.message}`);
      await this.telegram.sendMessage(job.chatId!, this.t(`#${job.id} 启动失败：${error.message}`, `#${job.id} failed to start: ${error.message}`));
    } finally {
      this.approvals.cancelPendingApprovalsForJob(job, this.t("任务已结束，审批已自动拒绝。", "Task ended; approval was denied automatically."));
      this.currentJob = null;
      this.runNextJob();
    }
  }

  private runNextJob(): void {
    const next = this.queue.shift();
    if (!next) return;
    this.runJob(next).catch((error: any) => console.error(`queued job failed outside runner: ${error.stack || error.message}`));
  }

  private t(zh: string, en: string): string {
    return text(this.config, zh, en);
  }
}
