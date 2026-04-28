import { findLast } from "../utils";
import { AppServerClient } from "./app-server-client";

export async function readAppServerFinalText(client: AppServerClient, threadId: string, turnId: string): Promise<string> {
  try {
    const response = await client.request("thread/read", { threadId, includeTurns: true });
    return extractFinalTextFromThread(response.thread, turnId);
  } catch (error: any) {
    console.error(`thread/read failed: ${error.message}`);
    return "";
  }
}

function extractFinalTextFromThread(thread: any, turnId: string): string {
  const turns = Array.isArray(thread?.turns) ? thread.turns : [];
  if (turns.length === 0) return "";
  const targetTurn = turns.find((turn: any) => turn.id === turnId) || turns[turns.length - 1];
  const messages = (targetTurn.items || []).filter((item: any) => item.type === "agentMessage" && item.text?.trim());
  const finalMessage = findLast(messages, (item: any) => item.phase === "final_answer") || findLast(messages, () => true);
  return finalMessage?.text?.trim() || "";
}

export function formatTurnFailure(turn: any): string {
  if (!turn || turn.status === "completed") return "";
  if (turn.status === "interrupted") return "任务已被中断。";
  if (turn.status === "failed") return `Codex turn failed: ${JSON.stringify(turn.error || "unknown")}`;
  return `Codex turn ended with status: ${turn.status}`;
}
