import { spawn } from "node:child_process";
import type { Config, Job } from "../types";
import type { StateStore } from "../state";
import { AppServerClient } from "./app-server-client";

export async function openAppServerThread(
  config: Config,
  state: StateStore,
  client: AppServerClient,
  job: Job
): Promise<{ thread: any; resumed: boolean }> {
  if (job.mode === "resume") {
    const storedThreadId = state.getThreadIdForJob(job);
    const fallbackThreadId =
      storedThreadId || job.chatId
        ? null
        : await findLatestAppServerThreadId(client, job).catch((error: any) => {
            console.error(`failed to find latest app-server thread: ${error.message}`);
            return null;
          });
    for (const candidate of [storedThreadId, fallbackThreadId].filter(Boolean)) {
      try {
        const response = await client.request("thread/resume", {
          threadId: candidate,
          cwd: job.project.workdir,
          model: config.codexModel || null,
          approvalPolicy: config.approvalPolicy,
          approvalsReviewer: "user",
          sandbox: config.codexSandbox,
          config: {},
          persistExtendedHistory: true,
        });
        return { thread: response.thread, resumed: true };
      } catch (error: any) {
        console.error(`failed to resume app-server thread ${candidate}: ${error.message}`);
        if (candidate === storedThreadId) state.forgetThreadForJob(job);
      }
    }
  }
  const response = await client.request("thread/start", {
    cwd: job.project.workdir,
    model: config.codexModel || null,
    approvalPolicy: config.approvalPolicy,
    approvalsReviewer: "user",
    sandbox: config.codexSandbox,
    config: {},
    serviceName: "remote-codex",
    ephemeral: false,
    experimentalRawEvents: false,
    persistExtendedHistory: true,
  });
  return { thread: response.thread, resumed: false };
}

export function openAppThreadIfConfigured(config: Config, threadId: string): void {
  if (!config.autoOpenApp || !threadId) return;
  const child = spawn("/usr/bin/open", [buildAppThreadLink(threadId)], { stdio: "ignore", detached: true });
  child.once("error", (error) => console.error(`failed to open Codex App thread: ${error.message}`));
  child.unref();
}

async function findLatestAppServerThreadId(client: AppServerClient, job: Job): Promise<string | null> {
  const response = await client.request("thread/list", { limit: 20, sortKey: "updated_at", sourceKinds: [], archived: false, cwd: job.project.workdir });
  return response.data?.[0]?.id || null;
}

export function buildAppThreadLink(threadId: string): string {
  return `codex://threads/${threadId}`;
}
