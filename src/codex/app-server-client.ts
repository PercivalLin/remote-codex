import { spawn } from "node:child_process";
import type { AppServerMessage, Config } from "../types";
import { BoundedBuffer } from "../utils";
import { buildCodexChildEnv } from "./env";

export class AppServerClient {
  nextId = 1;
  pending = new Map<number, any>();
  notifications: AppServerMessage[] = [];
  notificationHandlers = new Set<(message: AppServerMessage) => void>();
  serverRequestHandlers = new Set<(message: AppServerMessage) => Promise<any>>();
  notificationWaiters = new Set<any>();
  stdoutRemainder = "";
  stderr = new BoundedBuffer(80_000);
  closed = false;
  child: ReturnType<typeof spawn>;

  constructor(private readonly config: Config, cwd: string) {
    this.child = spawn(config.codexBin, ["app-server", "--listen", "stdio://"], { cwd, stdio: ["pipe", "pipe", "pipe"], env: buildCodexChildEnv() });
    this.child.stdout?.setEncoding("utf8");
    this.child.stdout?.on("data", (chunk) => this.handleStdout(chunk));
    this.child.stderr?.on("data", (chunk) => this.stderr.push(chunk));
    this.child.once("error", (error) => this.rejectAll(error));
    this.child.once("close", (code, signal) => {
      this.closed = true;
      if (this.stdoutRemainder.trim()) this.handleLine(this.stdoutRemainder.trim());
      this.rejectAll(new Error(`Codex app-server exited with code ${code ?? "unknown"}${signal ? ` signal ${signal}` : ""}`));
    });
  }

  request(method: string, params?: any, options: { timeoutMs?: number } = {}): Promise<any> {
    if (this.closed) return Promise.reject(new Error("Codex app-server is not running."));
    const id = this.nextId++;
    const payload = params === undefined ? { jsonrpc: "2.0", id, method } : { jsonrpc: "2.0", id, method, params };
    return new Promise((resolve, reject) => {
      const timeout = options.timeoutMs
        ? setTimeout(() => {
            this.pending.delete(id);
            reject(new Error(`Timed out waiting for app-server response: ${method}`));
          }, options.timeoutMs)
        : null;
      timeout?.unref();
      this.pending.set(id, { resolve, reject, timeout });
      this.child.stdin?.write(`${JSON.stringify(payload)}\n`, (error) => {
        if (error) this.rejectRequest(id, error);
      });
    });
  }

  onNotification(handler: (message: AppServerMessage) => void): () => void {
    this.notificationHandlers.add(handler);
    return () => this.notificationHandlers.delete(handler);
  }

  onServerRequest(handler: (message: AppServerMessage) => Promise<any>): () => void {
    this.serverRequestHandlers.add(handler);
    return () => this.serverRequestHandlers.delete(handler);
  }

  waitForNotification(predicate: (message: AppServerMessage) => boolean, timeoutMs: number): Promise<AppServerMessage> {
    const existing = this.notifications.find(predicate);
    if (existing) return Promise.resolve(existing);
    if (this.closed) return Promise.reject(new Error("Codex app-server exited before notification."));
    return new Promise((resolve, reject) => {
      const waiter: any = {
        predicate,
        resolve,
        reject,
        timeout: setTimeout(() => {
          this.notificationWaiters.delete(waiter);
          reject(new Error("Timed out waiting for app-server notification."));
        }, timeoutMs),
      };
      waiter.timeout.unref();
      this.notificationWaiters.add(waiter);
    });
  }

  close(signal: NodeJS.Signals = "SIGTERM"): void {
    if (!this.child.killed) this.child.kill(signal);
  }

  stderrText(): string {
    return this.stderr.toString();
  }

  private handleStdout(chunk: string): void {
    this.stdoutRemainder += chunk;
    let newlineIndex = this.stdoutRemainder.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = this.stdoutRemainder.slice(0, newlineIndex).trim();
      this.stdoutRemainder = this.stdoutRemainder.slice(newlineIndex + 1);
      if (line) this.handleLine(line);
      newlineIndex = this.stdoutRemainder.indexOf("\n");
    }
  }

  private handleLine(line: string): void {
    let message: AppServerMessage;
    try {
      message = JSON.parse(line);
    } catch {
      this.stderr.push(`[app-server stdout] ${line}\n`);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(message, "id") && message.method) return this.handleServerRequest(message);
    if (Object.prototype.hasOwnProperty.call(message, "id")) return this.resolveResponse(message);
    if (message.method) this.handleNotification(message);
  }

  private resolveResponse(message: AppServerMessage): void {
    const pending = this.pending.get(Number(message.id));
    if (!pending) return;
    this.pending.delete(Number(message.id));
    clearTimeout(pending.timeout);
    if (message.error) pending.reject(new Error(formatRpcError(message.error)));
    else pending.resolve(message.result);
  }

  private handleNotification(message: AppServerMessage): void {
    this.notifications.push(message);
    while (this.notifications.length > 200) this.notifications.shift();
    for (const waiter of Array.from(this.notificationWaiters)) {
      if (waiter.predicate(message)) {
        this.notificationWaiters.delete(waiter);
        clearTimeout(waiter.timeout);
        waiter.resolve(message);
      }
    }
    for (const handler of this.notificationHandlers) {
      try {
        handler(message);
      } catch (error: any) {
        console.error(`app-server notification handler failed: ${error.message}`);
      }
    }
  }

  private handleServerRequest(message: AppServerMessage): void {
    const handler = this.serverRequestHandlers.values().next().value;
    if (!handler) return this.respondError(message.id!, new Error(`Unsupported app-server request: ${message.method}`));
    Promise.resolve()
      .then(() => handler(message))
      .then((result) => this.respond(message.id!, result || {}))
      .catch((error) => this.respondError(message.id!, error));
  }

  private respond(id: string | number, result: any): void {
    this.writeJson({ jsonrpc: "2.0", id, result });
  }

  private respondError(id: string | number, error: Error): void {
    this.writeJson({ jsonrpc: "2.0", id, error: { code: -32603, message: error?.message || "Remote Codex failed to handle app-server request." } });
  }

  private writeJson(payload: any): void {
    if (this.closed) return;
    this.child.stdin?.write(`${JSON.stringify(payload)}\n`, (error) => {
      if (error) this.rejectAll(error);
    });
  }

  private rejectRequest(id: number, error: Error): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    clearTimeout(pending.timeout);
    pending.reject(error);
  }

  private rejectAll(error: Error): void {
    for (const [id, pending] of this.pending) {
      this.pending.delete(id);
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    for (const waiter of Array.from(this.notificationWaiters)) {
      this.notificationWaiters.delete(waiter);
      clearTimeout(waiter.timeout);
      waiter.reject(error);
    }
  }
}

function formatRpcError(error: any): string {
  const message = error?.message || "Unknown JSON-RPC error";
  const code = error?.code === undefined ? "" : ` (${error.code})`;
  const data = error?.data === undefined ? "" : `: ${JSON.stringify(error.data)}`;
  return `${message}${code}${data}`;
}
