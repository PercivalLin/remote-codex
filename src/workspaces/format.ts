import type { Config } from "../types";

export function workspaceLines(config: Config): string[] {
  const lines: string[] = [];
  for (const project of config.projects.values()) {
    const marker = project.alias === config.defaultProjectAlias ? " (default)" : "";
    lines.push(`${project.alias}${marker}\t${project.workdir}`);
  }
  return lines;
}
