import type { ChildProcess } from "node:child_process";

export type Executor = "app-server" | "exec";
export type ApprovalPolicy = "never" | "on-request" | "on-failure" | "untrusted";
export type SandboxMode = "read-only" | "workspace-write";
export type Language = "zh" | "en";

export interface Project {
  alias: string;
  workdir: string;
}

export interface Config {
  configPath: string;
  configDir: string;
  language: Language;
  telegramToken: string;
  allowedChatIds: Set<string>;
  allowedUserIds: Set<string>;
  allowTelegramWorkspaceManagement: boolean;
  telegramProxyUrl: string;
  telegramProxyTlsRejectUnauthorized: boolean;
  telegramStream: boolean;
  telegramStreamIntervalMs: number;
  telegramMaxUploadBytes: number;
  pollTimeoutSeconds: number;
  dropPendingUpdates: boolean;
  workdir: string;
  defaultProjectAlias: string;
  projects: Map<string, Project>;
  statePath: string;
  codexBin: string;
  executor: Executor;
  autoOpenApp: boolean;
  approvalPolicy: ApprovalPolicy;
  approvalTimeoutMs: number;
  codexSandbox: SandboxMode;
  codexModel: string;
  maxRunMs: number;
  maxPromptChars: number;
}

export interface Job {
  id: string;
  chatId?: string;
  prompt: string;
  mode: "new" | "resume";
  project: Project;
  createdAt: Date;
  child?: ChildProcess;
  cancel?: () => Promise<void> | void;
  cancelled?: boolean;
  timedOut?: boolean;
  threadId?: string;
}

export interface CodexResult {
  code: number | null;
  finalText: string;
  header: string;
  signal?: NodeJS.Signals | null;
  timedOut: boolean;
  telegramFinalDelivered?: boolean;
  threadId?: string | null;
  appLink?: string | null;
}

export interface AppServerMessage {
  jsonrpc?: string;
  id?: number | string;
  method?: string;
  params?: any;
  result?: any;
  error?: any;
}

export interface CliOptions {
  command: string;
  configPath?: string;
  project?: string;
  continueSession?: boolean;
  prompt: string;
  serviceAction?: string;
  configAction?: string;
  configArgs?: string[];
  logsTarget?: string;
  tailLines?: number;
  workspacesAction?: string;
  workspacesArgs?: string[];
  nodeBin?: string;
  help?: boolean;
}
