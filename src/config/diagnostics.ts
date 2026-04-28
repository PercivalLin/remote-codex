import { spawnSync } from "node:child_process";

export function readCommandVersion(command: string): string {
  const result = spawnSync(command, ["--version"], { encoding: "utf8", timeout: 10_000 });
  if (result.error || result.status !== 0) return "";
  return (result.stdout || result.stderr || "").trim().split(/\r?\n/)[0] || "";
}
