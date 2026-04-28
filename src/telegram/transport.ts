import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import type { Config } from "../types";
import { TelegramProxyAgent } from "./proxy";
import type { MultipartFile, TelegramHttpResponse } from "./types";

export async function postJsonViaProxy(url: string, body: any, config: Config): Promise<TelegramHttpResponse> {
  const target = new URL(url);
  const payload = JSON.stringify(body);
  const agent = new TelegramProxyAgent(config);
  const timeoutMs = telegramJsonTimeoutMs(body);
  return new Promise((resolve, reject) => {
    const request = https.request(
      target,
      {
        method: "POST",
        agent,
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (response) => collectTelegramResponse(response, resolve, reject)
    );
    request.once("timeout", () => request.destroy(new Error(`Timed out waiting for Telegram response after ${Math.round(timeoutMs / 1000)}s.`)));
    request.once("error", reject);
    request.end(payload);
  });
}

export async function postTelegramMultipart(
  url: string,
  fields: Record<string, any>,
  file: MultipartFile,
  config: Config
): Promise<TelegramHttpResponse> {
  const target = new URL(url);
  const boundary = makeMultipartBoundary();
  const uploadFile = openUploadFile(file.filePath);
  const fileStat = uploadFile.stat;
  const fieldBuffers: Buffer[] = [];
  for (const [name, value] of Object.entries(fields || {})) {
    if (value === undefined || value === null || value === "") continue;
    fieldBuffers.push(
      Buffer.from([`--${boundary}`, `Content-Disposition: form-data; name="${escapeMultipartToken(name)}"`, "", String(value), ""].join("\r\n"))
    );
  }
  const fileHeader = Buffer.from(
    [
      `--${boundary}`,
      `Content-Disposition: form-data; name="${escapeMultipartToken(file.fieldName)}"; filename="${escapeMultipartToken(file.filename)}"`,
      "Content-Type: application/octet-stream",
      "",
      "",
    ].join("\r\n")
  );
  const fileFooter = Buffer.from(`\r\n--${boundary}--\r\n`);
  const contentLength = fieldBuffers.reduce((total, buffer) => total + buffer.length, 0) + fileHeader.length + fileStat.size + fileFooter.length;

  return new Promise((resolve, reject) => {
    let streamStarted = false;
    const rejectAndClose = (error: Error) => {
      if (!streamStarted) closeFd(uploadFile.fd);
      reject(error);
    };
    const request = https.request(
      target,
      {
        method: "POST",
        agent: config.telegramProxyUrl ? new TelegramProxyAgent(config) : undefined,
        headers: {
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "content-length": contentLength,
        },
        timeout: 120_000,
      },
      (response) => collectTelegramResponse(response, resolve, reject)
    );
    request.once("timeout", () => request.destroy(new Error("Timed out uploading document to Telegram.")));
    request.once("error", rejectAndClose);
    for (const fieldBuffer of fieldBuffers) request.write(fieldBuffer);
    request.write(fileHeader);
    const stream = fs.createReadStream(file.filePath, { fd: uploadFile.fd, autoClose: true });
    streamStarted = true;
    stream.once("error", (error) => request.destroy(error));
    stream.once("end", () => request.end(fileFooter));
    stream.pipe(request, { end: false });
  });
}

export function downloadTelegramFile(url: string, destinationPath: string, maxBytes: number, config: Config, expectedParentRealPath?: string): Promise<number> {
  const target = new URL(url);
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true, mode: 0o700 });
  const parent = inspectStableDestinationParent(destinationPath, expectedParentRealPath);
  const tempPath = makeDownloadTempPath(config);

  return new Promise((resolve, reject) => {
    let settled = false;
    let downloaded = 0;
    const cleanup = (error?: Error) => {
      if (settled) return;
      settled = true;
      fs.rmSync(tempPath, { force: true });
      if (error) reject(error);
    };
    const request = https.request(
      target,
      {
        method: "GET",
        agent: config.telegramProxyUrl ? new TelegramProxyAgent(config) : undefined,
        timeout: 120_000,
      },
      (response) => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          cleanup(new Error(`Telegram file download failed: ${response.statusCode} ${response.statusMessage || ""}`.trim()));
          response.resume();
          return;
        }
        const contentLength = Number(response.headers["content-length"] || 0);
        if (Number.isFinite(maxBytes) && contentLength > maxBytes) {
          cleanup(new Error(`Telegram file is too large: ${contentLength} bytes.`));
          response.resume();
          return;
        }
        try {
          assertSameDestinationParent(destinationPath, parent);
        } catch (error: any) {
          cleanup(error);
          response.resume();
          return;
        }
        const output = fs.createWriteStream(tempPath, { flags: "wx", mode: 0o600 });
        response.on("data", (chunk: Buffer) => {
          downloaded += chunk.length;
          if (Number.isFinite(maxBytes) && downloaded > maxBytes) {
            request.destroy(new Error(`Telegram file is too large: ${downloaded} bytes.`));
          }
        });
        output.once("error", cleanup);
        output.once("finish", () => {
          if (settled) return;
          try {
            moveDownloadedFileIntoWorkspace(tempPath, destinationPath, parent);
            settled = true;
            resolve(downloaded);
          } catch (error: any) {
            cleanup(error);
          }
        });
        response.pipe(output);
      }
    );
    request.once("timeout", () => request.destroy(new Error("Timed out downloading Telegram file.")));
    request.once("error", cleanup);
    request.end();
  });
}

export function telegramJsonTimeoutMs(body: any): number {
  const longPollSeconds = Number(body?.timeout || 0);
  if (Number.isFinite(longPollSeconds) && longPollSeconds > 0) {
    return Math.max(30_000, Math.ceil(longPollSeconds * 1000) + 10_000);
  }
  return 30_000;
}

export function assertStableDestinationParent(destinationPath: string, expectedParentRealPath?: string): string {
  return inspectStableDestinationParent(destinationPath, expectedParentRealPath).realPath;
}

export function moveDownloadedFileIntoWorkspace(tempPath: string, destinationPath: string, expectedParent: DestinationParent): void {
  assertSameDestinationParent(destinationPath, expectedParent);
  const srcFd = fs.openSync(tempPath, fs.constants.O_RDONLY | noFollowFlag());
  let destFd: number | undefined;
  let createdDestination = false;
  try {
    destFd = fs.openSync(destinationPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollowFlag(), 0o600);
    createdDestination = true;
    assertSameDestinationParent(destinationPath, expectedParent);
    copyFileDescriptors(srcFd, destFd);
    assertSameDestinationParent(destinationPath, expectedParent);
    fs.unlinkSync(tempPath);
  } catch (error) {
    if (createdDestination) fs.rmSync(destinationPath, { force: true });
    throw error;
  } finally {
    closeFd(srcFd);
    if (destFd !== undefined) closeFd(destFd);
  }
}

interface DestinationParent {
  realPath: string;
  dev: number;
  ino: number;
}

function inspectStableDestinationParent(destinationPath: string, expectedParentRealPath?: string): DestinationParent {
  const parentPath = path.dirname(destinationPath);
  const stat = fs.lstatSync(parentPath);
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to write through symlinked Telegram download directory: ${parentPath}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Telegram download parent is not a directory: ${parentPath}`);
  }
  const parentRealPath = fs.realpathSync(parentPath);
  if (expectedParentRealPath && parentRealPath !== expectedParentRealPath) {
    throw new Error(`Telegram download directory changed while receiving file: ${parentPath}`);
  }
  return { realPath: parentRealPath, dev: stat.dev, ino: stat.ino };
}

function assertSameDestinationParent(destinationPath: string, expectedParent: DestinationParent): void {
  const current = inspectStableDestinationParent(destinationPath, expectedParent.realPath);
  if (current.dev !== expectedParent.dev || current.ino !== expectedParent.ino) {
    throw new Error(`Telegram download directory changed while receiving file: ${path.dirname(destinationPath)}`);
  }
}

function makeDownloadTempPath(config: Config): string {
  const tempDir = path.join(config.configDir, "tmp");
  fs.mkdirSync(tempDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(tempDir, 0o700);
  return path.join(tempDir, `telegram-download-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
}

function copyFileDescriptors(srcFd: number, destFd: number): void {
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let bytesRead = 0;
  do {
    bytesRead = fs.readSync(srcFd, buffer, 0, buffer.length, null);
    let offset = 0;
    while (offset < bytesRead) {
      offset += fs.writeSync(destFd, buffer, offset, bytesRead - offset);
    }
  } while (bytesRead > 0);
}

function noFollowFlag(): number {
  return typeof fs.constants.O_NOFOLLOW === "number" ? fs.constants.O_NOFOLLOW : 0;
}

function collectTelegramResponse(response: any, resolve: (response: TelegramHttpResponse) => void, reject: (error: Error) => void): void {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer) => chunks.push(chunk));
  response.once("end", () => {
    const text = Buffer.concat(chunks).toString("utf8");
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (error: any) {
      reject(new Error(`Telegram returned invalid JSON: ${error.message}`));
      return;
    }
    resolve({
      ok: response.statusCode >= 200 && response.statusCode < 300,
      status: response.statusCode,
      statusText: response.statusMessage || "",
      payload: parsed,
    });
  });
}

function makeMultipartBoundary(): string {
  return `----remote-codex-${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

function escapeMultipartToken(value: string): string {
  return String(value || "").replace(/[\r\n"]/g, "_").slice(0, 200);
}

function openUploadFile(filePath: string): { fd: number; stat: fs.Stats } {
  const fd = fs.openSync(filePath, fs.constants.O_RDONLY | noFollowFlag());
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw new Error("Only regular files can be uploaded.");
    return { fd, stat };
  } catch (error) {
    closeFd(fd);
    throw error;
  }
}

function closeFd(fd: number): void {
  try {
    fs.closeSync(fd);
  } catch {
    // Best effort.
  }
}
