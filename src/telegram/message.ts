import type { TelegramIncomingFile } from "./types";

export function extractText(message: any): string {
  return String(message.text || message.caption || "").trim();
}

export function extractIncomingFile(message: any): TelegramIncomingFile | null {
  if (message?.document?.file_id) {
    return {
      fileId: String(message.document.file_id),
      filename: String(message.document.file_name || `document-${message.message_id || Date.now()}`),
      size: Number(message.document.file_size || 0),
      kind: "document",
    };
  }
  if (Array.isArray(message?.photo) && message.photo.length > 0) {
    const photo = [...message.photo].sort((a: any, b: any) => Number(b.file_size || b.width * b.height || 0) - Number(a.file_size || a.width * a.height || 0))[0];
    if (photo?.file_id) {
      return {
        fileId: String(photo.file_id),
        filename: `photo-${message.message_id || photo.file_unique_id || Date.now()}.jpg`,
        size: Number(photo.file_size || 0),
        kind: "photo",
      };
    }
  }
  return null;
}

export function stripBotName(text: string): string {
  return text.replace(/^\/([a-zA-Z0-9_]+)@[a-zA-Z0-9_]+/, "/$1");
}

export function parseTask(text: string): { mode: "new" | "resume" | "unknown"; prompt: string } {
  const normalized = stripBotName(text);
  if (normalized.startsWith("/codex ")) return { mode: "new", prompt: normalized.slice("/codex ".length).trim() };
  if (normalized === "/codex") return { mode: "new", prompt: "" };
  if (normalized.startsWith("/continue ")) return { mode: "resume", prompt: normalized.slice("/continue ".length).trim() };
  if (normalized === "/continue") return { mode: "resume", prompt: "" };
  if (normalized.startsWith("/")) return { mode: "unknown", prompt: "" };
  return { mode: "new", prompt: normalized };
}

export function splitTelegramText(text: string): string[] {
  const max = 3900;
  const input = String(text);
  if (input.length <= max) return [input];
  const chunks = [];
  let rest = input;
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n", max);
    if (cut < max * 0.6) cut = max;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks.map((chunk, index) => (chunks.length > 1 ? `[${index + 1}/${chunks.length}]\n${chunk}` : chunk));
}

export function clampTelegramText(text: string, max: number): string {
  const input = String(text || "");
  if (input.length <= max) return input;
  return `${input.slice(0, Math.max(0, max - 40)).trimEnd()}\n\n...已截断预览`;
}
