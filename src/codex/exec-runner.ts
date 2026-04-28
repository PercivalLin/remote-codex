import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import type { CodexResult, Config, Job } from "../types";
import { BoundedBuffer, formatDuration, removeFile, waitForExit } from "../utils";
import { buildCodexChildEnv } from "./env";

export async function runExecJob(config: Config, job: Job): Promise<CodexResult> {
  const startedAt = Date.now();
  const outputPath = path.join(os.tmpdir(), `remote-codex-${job.id}.txt`);
  const args = buildCodexArgs(config, job, outputPath);
  const stdout = new BoundedBuffer(80_000);
  const stderr = new BoundedBuffer(80_000);
  let timeout: NodeJS.Timeout | undefined;
  let childExited = false;

  try {
    const child = spawn(config.codexBin, args, {
      cwd: job.project.workdir,
      stdio: ["pipe", "pipe", "pipe"],
      env: buildCodexChildEnv(),
    });
    job.child = child;
    child.stdout?.on("data", (chunk) => stdout.push(chunk));
    child.stderr?.on("data", (chunk) => stderr.push(chunk));
    child.once("close", () => {
      childExited = true;
    });
    job.cancel = () => {
      child.kill("SIGTERM");
    };
    timeout = setTimeout(() => {
      job.timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!childExited) child.kill("SIGKILL");
      }, 5000).unref();
    }, config.maxRunMs);
    timeout.unref();
    child.stdin?.end(job.prompt);

    const result = await waitForExit(child);
    clearTimeout(timeout);
    const elapsed = formatDuration(Date.now() - startedAt);
    const finalText = readFinalText(outputPath, stdout, stderr);
    const header = job.timedOut
      ? `#${job.id} 超时结束，用时 ${elapsed}。`
      : result.code === 0
        ? `#${job.id} 完成，用时 ${elapsed}。`
        : `#${job.id} 失败，退出码 ${result.code ?? "unknown"}，用时 ${elapsed}。`;
    return { code: result.code, finalText, header, signal: result.signal, timedOut: Boolean(job.timedOut) };
  } finally {
    clearTimeout(timeout);
    removeFile(outputPath);
  }
}

function buildCodexArgs(config: Config, job: Job, outputPath: string): string[] {
  const common = ["--skip-git-repo-check", "--output-last-message", outputPath];
  if (config.codexModel) common.push("--model", config.codexModel);
  if (job.mode === "resume") return ["exec", "resume", "--last", ...common, "-"];
  return ["exec", "-C", job.project.workdir, "--sandbox", config.codexSandbox, ...common, "--color", "never", "-"];
}

function readFinalText(outputPath: string, stdout: BoundedBuffer, stderr: BoundedBuffer): string {
  if (fs.existsSync(outputPath)) {
    const text = fs.readFileSync(outputPath, "utf8").trim();
    if (text) return text;
  }
  const out = stdout.toString().trim();
  const err = stderr.toString().trim();
  if (out && err) return `${out}\n\nstderr:\n${err}`;
  return out || err;
}
