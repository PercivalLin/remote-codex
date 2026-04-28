import type { AppServerMessage } from "../types";

export interface CodexCallbacks {
  onDelta?: (delta: string) => void;
  onThreadStarted?: (details: { threadId: string; appLink: string; resumed: boolean }) => Promise<void> | void;
  onServerRequest?: (message: AppServerMessage) => Promise<any>;
}
