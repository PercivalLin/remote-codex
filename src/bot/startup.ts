import type { Config } from "../types";
import type { StateStore } from "../state";

export function logBotStartup(config: Config, state: StateStore): void {
  console.log(`remote-codex started. default workspace=${config.defaultProjectAlias} (${state.getProjectByAlias(config.defaultProjectAlias)?.workdir})`);
  console.log(`workspace aliases=${Array.from(config.projects.keys()).join(",")}`);
  console.log(`codex executor=${config.executor}`);
  console.log(`codex approval policy=${config.approvalPolicy}`);
  console.log(`config path=${config.configPath}`);
  console.log(`state path=${config.statePath}`);
  console.log(config.allowedChatIds.size > 0 ? `authorized chat ids=${Array.from(config.allowedChatIds).join(",")}` : "no authorized chat ids configured; only /id will be answered");
  if (config.allowedUserIds.size > 0) console.log(`authorized user ids=${Array.from(config.allowedUserIds).join(",")}`);
}
