import fs from "node:fs";
import path from "node:path";
import type { Config, Job, Project } from "./types";

export class StateStore {
  private activeProjectsByChat = new Map<string, string>();
  private activeThreadsByChatWorkspace = new Map<string, string>();

  constructor(private readonly config: Config) {}

  load(): void {
    if (!fs.existsSync(this.config.statePath)) return;
    assertRegularStateFile(this.config.statePath);
    ensurePrivateStateFile(this.config.statePath);
    let state: any;
    try {
      state = JSON.parse(fs.readFileSync(this.config.statePath, "utf8"));
    } catch (error: any) {
      console.error(`failed to read workspace state: ${error.message}`);
      return;
    }

    for (const [chatId, alias] of Object.entries(state?.chatProjects || {})) {
      if (this.config.projects.has(String(alias))) this.activeProjectsByChat.set(chatId, String(alias));
    }
    for (const [key, value] of Object.entries(state?.chatThreads || {})) {
      const threadId = typeof value === "string" ? value : (value as any)?.threadId;
      if (typeof threadId === "string" && threadId.trim()) {
        this.activeThreadsByChatWorkspace.set(key, threadId.trim());
      }
    }
  }

  save(): void {
    const state = {
      version: 2,
      updatedAt: new Date().toISOString(),
      chatProjects: Object.fromEntries(this.activeProjectsByChat),
      chatThreads: Object.fromEntries(this.activeThreadsByChatWorkspace),
    };
    fs.mkdirSync(path.dirname(this.config.statePath), { recursive: true, mode: 0o700 });
    assertRegularStateFile(this.config.statePath, { allowMissing: true });
    fs.writeFileSync(this.config.statePath, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    fs.chmodSync(this.config.statePath, 0o600);
  }

  getActiveProject(chatId: string): Project {
    const alias = this.activeProjectsByChat.get(chatId) || this.config.defaultProjectAlias;
    return this.getProjectByAlias(alias) || this.getProjectByAlias(this.config.defaultProjectAlias)!;
  }

  getProjectByAlias(alias: string): Project | null {
    return this.config.projects.get(String(alias || "").trim()) || null;
  }

  setActiveProject(chatId: string, alias: string): void {
    this.activeProjectsByChat.set(chatId, alias);
    this.save();
  }

  getThreadIdForJob(job: Job): string | null {
    return this.activeThreadsByChatWorkspace.get(this.getThreadStateKey(job)) || null;
  }

  rememberThreadForJob(job: Job, threadId: string): void {
    this.activeThreadsByChatWorkspace.set(this.getThreadStateKey(job), threadId);
    this.saveSafely("failed to save app-server thread state");
  }

  forgetThreadForJob(job: Job): void {
    this.activeThreadsByChatWorkspace.delete(this.getThreadStateKey(job));
    this.saveSafely("failed to save app-server thread state");
  }

  private saveSafely(label: string): void {
    try {
      this.save();
    } catch (error: any) {
      console.error(`${label}: ${error.message}`);
    }
  }

  private getThreadStateKey(job: Job): string {
    const owner = job.chatId ? `chat:${job.chatId}` : "simulate";
    return `${owner}:${job.project.alias}`;
  }
}

function assertRegularStateFile(filePath: string, options: { allowMissing?: boolean } = {}): void {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(filePath);
  } catch (error: any) {
    if (options.allowMissing && error.code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to use symlinked state file: ${filePath}`);
  }
  if (!stat.isFile()) {
    throw new Error(`State path is not a regular file: ${filePath}`);
  }
}

function ensurePrivateStateFile(filePath: string): void {
  const mode = fs.statSync(filePath).mode & 0o777;
  if ((mode & 0o077) !== 0) {
    try {
      fs.chmodSync(filePath, 0o600);
    } catch (error: any) {
      throw new Error(`state file is readable by group/others and could not be secured with chmod 600: ${error.message}`);
    }
    const fixedMode = fs.statSync(filePath).mode & 0o777;
    if ((fixedMode & 0o077) !== 0) {
      throw new Error(`state file is readable by group/others; run chmod 600 ${filePath}`);
    }
  }
}
