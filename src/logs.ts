import fs from "node:fs";
import path from "node:path";
import { DEFAULT_CONFIG_PATH, logDirForConfigPath } from "./config";

const DEFAULT_TAIL_LINES = 80;
const MAX_TAIL_LINES = 1000;

export function runLogsCommand(target = "paths", requestedLines = DEFAULT_TAIL_LINES, configPath = DEFAULT_CONFIG_PATH): void {
  const logDir = logDirForConfigPath(configPath);
  const lineCount = clampTailLines(requestedLines);
  switch (target || "paths") {
    case "path":
    case "paths":
      printLogPaths(logDir);
      return;
    case "out":
      printTail(path.join(logDir, "out.log"), lineCount);
      return;
    case "err":
      printTail(path.join(logDir, "err.log"), lineCount);
      return;
    case "all":
    case "both":
      console.log("== out.log ==");
      printTail(path.join(logDir, "out.log"), lineCount);
      console.log("\n== err.log ==");
      printTail(path.join(logDir, "err.log"), lineCount);
      return;
    default:
      throw new Error("Usage: remote-codex logs [paths|out|err|all] [--tail N]");
  }
}

export function tailText(text: string, lineCount: number): string {
  const count = clampTailLines(lineCount);
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines.slice(-count).join("\n");
}

function printLogPaths(logDir: string): void {
  console.log(`logs=${logDir}`);
  console.log(`stdoutLog=${path.join(logDir, "out.log")}`);
  console.log(`stderrLog=${path.join(logDir, "err.log")}`);
}

function printTail(filePath: string, lineCount: number): void {
  if (!fs.existsSync(filePath)) {
    console.log(`(missing) ${filePath}`);
    return;
  }
  if (!fs.statSync(filePath).isFile()) {
    console.log(`(not a file) ${filePath}`);
    return;
  }
  const content = tailText(fs.readFileSync(filePath, "utf8"), lineCount);
  console.log(content || `(empty) ${filePath}`);
}

function clampTailLines(value: number): number {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TAIL_LINES;
  return Math.min(parsed, MAX_TAIL_LINES);
}
