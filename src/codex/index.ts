import type { CodexResult, Config, Job } from "../types";
import type { StateStore } from "../state";
import type { CodexCallbacks } from "./types";
import { runAppServerJob } from "./app-server-runner";
import { runExecJob } from "./exec-runner";

export type { CodexCallbacks } from "./types";
export { buildAppThreadLink } from "./app-server-thread";

export class CodexRunner {
  constructor(private readonly config: Config, private readonly state: StateStore) {}

  execute(job: Job, callbacks: CodexCallbacks = {}): Promise<CodexResult> {
    return this.config.executor === "app-server"
      ? runAppServerJob(this.config, this.state, job, callbacks)
      : runExecJob(this.config, job);
  }
}
