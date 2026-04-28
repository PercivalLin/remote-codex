import type { CodexResult, Config, Job } from "../types";
import type { StateStore } from "../state";
import { formatDuration } from "../utils";
import { AppServerClient } from "./app-server-client";
import type { CodexCallbacks } from "./types";
import { getPackageVersion } from "./package-version";
import { buildAppThreadLink, openAppServerThread, openAppThreadIfConfigured } from "./app-server-thread";
import { formatTurnFailure, readAppServerFinalText } from "./app-server-result";

export async function runAppServerJob(
  config: Config,
  state: StateStore,
  job: Job,
  callbacks: CodexCallbacks
): Promise<CodexResult> {
  const startedAt = Date.now();
  const client = new AppServerClient(config, job.project.workdir);
  let timeout: NodeJS.Timeout | undefined;
  let threadId: string | null = null;
  let turnId: string | null = null;
  let completedTurn: any = null;
  let unsubscribeDelta: (() => void) | undefined;
  let unsubscribeServerRequest: (() => void) | undefined;
  const agentDeltas: string[] = [];

  const finishHeader = (code: number | null) => {
    const elapsed = formatDuration(Date.now() - startedAt);
    const appLine = threadId ? `\nCodex App: ${buildAppThreadLink(threadId)}` : "";
    if (job.timedOut) return `#${job.id} 超时结束，用时 ${elapsed}。${appLine}`;
    if (code === 0) return `#${job.id} 完成，用时 ${elapsed}。${appLine}`;
    return `#${job.id} 失败，退出码 ${code ?? "unknown"}，用时 ${elapsed}。${appLine}`;
  };

  try {
    job.child = client.child;
    unsubscribeServerRequest = client.onServerRequest((message) => {
      if (!callbacks.onServerRequest) {
        return Promise.reject(new Error(`Unsupported app-server request from Codex: ${message.method}`));
      }
      return callbacks.onServerRequest(message);
    });
    job.cancel = async () => {
      job.cancelled = true;
      if (threadId && turnId) {
        await client.request("turn/interrupt", { threadId, turnId }, { timeoutMs: 5000 }).catch((error: any) => {
          console.error(`turn interrupt failed: ${error.message}`);
        });
      }
      client.close("SIGTERM");
    };

    timeout = setTimeout(() => {
      job.timedOut = true;
      if (threadId && turnId) {
        client.request("turn/interrupt", { threadId, turnId }, { timeoutMs: 5000 }).catch((error: any) => {
          console.error(`turn interrupt after timeout failed: ${error.message}`);
        });
      }
      client.close("SIGTERM");
    }, config.maxRunMs);
    timeout.unref();

    await client.request("initialize", {
      clientInfo: { name: "remote-codex", title: "Remote Codex", version: getPackageVersion() },
      capabilities: { experimentalApi: true },
    });

    const opened = await openAppServerThread(config, state, client, job);
    threadId = opened.thread.id;
    job.threadId = threadId;
    state.rememberThreadForJob(job, threadId);
    openAppThreadIfConfigured(config, threadId);
    await callbacks.onThreadStarted?.({ threadId, appLink: buildAppThreadLink(threadId), resumed: opened.resumed });

    unsubscribeDelta = client.onNotification((message) => {
      if (
        message.method === "item/agentMessage/delta" &&
        message.params?.threadId === threadId &&
        (!turnId || message.params.turnId === turnId)
      ) {
        const delta = message.params.delta || "";
        agentDeltas.push(delta);
        callbacks.onDelta?.(delta);
      }
    });

    const turnResponse = await client.request("turn/start", {
      threadId,
      input: [{ type: "text", text: job.prompt, text_elements: [] }],
      cwd: job.project.workdir,
      approvalPolicy: config.approvalPolicy,
      approvalsReviewer: "user",
      model: config.codexModel || null,
    });
    turnId = turnResponse.turn.id;

    if (turnResponse.turn.status === "completed" || turnResponse.turn.status === "failed") {
      completedTurn = turnResponse.turn;
    } else {
      const completed = await client.waitForNotification(
        (message) => message.method === "turn/completed" && message.params?.threadId === threadId && message.params?.turn?.id === turnId,
        remainingMs(config, startedAt)
      );
      completedTurn = completed.params.turn;
    }

    clearTimeout(timeout);
    const finalText =
      (await readAppServerFinalText(client, threadId, turnId)) ||
      agentDeltas.join("").trim() ||
      formatTurnFailure(completedTurn) ||
      client.stderrText().trim();
    const code = completedTurn?.status === "completed" ? 0 : 1;
    return { code, finalText, header: finishHeader(code), timedOut: Boolean(job.timedOut), threadId, appLink: buildAppThreadLink(threadId) };
  } catch (error: any) {
    const code = job.timedOut ? 124 : 1;
    const stderr = client.stderrText().trim();
    const details = [error.message, stderr && `app-server stderr:\n${stderr}`].filter(Boolean).join("\n\n");
    return { code, finalText: details, header: finishHeader(code), timedOut: Boolean(job.timedOut), threadId, appLink: threadId ? buildAppThreadLink(threadId) : null };
  } finally {
    clearTimeout(timeout);
    unsubscribeDelta?.();
    unsubscribeServerRequest?.();
    client.close("SIGTERM");
  }
}

function remainingMs(config: Config, startedAt: number): number {
  return Math.max(1000, config.maxRunMs - (Date.now() - startedAt));
}
