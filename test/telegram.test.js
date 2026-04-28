const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  extractIncomingFile,
  parseTask,
  splitTelegramText,
  stripBotName,
  telegramJsonTimeoutMs,
} = require("../dist/telegram/index.js");
const { assertStableDestinationParent, postJsonViaProxy } = require("../dist/telegram/transport.js");

test("parseTask separates commands from plain prompts", () => {
  assert.deepEqual(parseTask("/codex fix the bug"), { mode: "new", prompt: "fix the bug" });
  assert.deepEqual(parseTask("/continue keep going"), { mode: "resume", prompt: "keep going" });
  assert.deepEqual(parseTask("plain text"), { mode: "new", prompt: "plain text" });
  assert.deepEqual(parseTask("/unknown"), { mode: "unknown", prompt: "" });
});

test("stripBotName keeps the command but removes Telegram bot suffix", () => {
  assert.equal(stripBotName("/codex@RemoteCodexBot hello"), "/codex hello");
});

test("splitTelegramText keeps long text in Telegram-sized chunks", () => {
  const chunks = splitTelegramText("a".repeat(9000));
  assert.equal(chunks.length, 3);
  assert.ok(chunks.every((chunk) => chunk.length <= 4096));
});

test("telegram JSON timeout accounts for long polling", () => {
  assert.equal(telegramJsonTimeoutMs({}), 30_000);
  assert.equal(telegramJsonTimeoutMs({ timeout: 1 }), 30_000);
  assert.equal(telegramJsonTimeoutMs({ timeout: 25 }), 35_000);
  assert.equal(telegramJsonTimeoutMs({ timeout: 60 }), 70_000);
});

test("telegram proxy JSON requests use long polling timeout", async () => {
  const originalRequest = https.request;
  let capturedTimeout = 0;
  https.request = (_target, options, callback) => {
    capturedTimeout = options.timeout;
    const request = new EventEmitter();
    request.end = () => {
      const response = new EventEmitter();
      response.statusCode = 200;
      response.statusMessage = "OK";
      process.nextTick(() => {
        callback(response);
        response.emit("data", Buffer.from(JSON.stringify({ ok: true, result: [] })));
        response.emit("end");
      });
    };
    request.destroy = (error) => request.emit("error", error);
    return request;
  };

  try {
    await postJsonViaProxy(
      "https://api.telegram.org/bot123/getUpdates",
      { timeout: 60 },
      { telegramProxyUrl: "http://127.0.0.1:7890", telegramProxyTlsRejectUnauthorized: true }
    );
  } finally {
    https.request = originalRequest;
  }

  assert.equal(capturedTimeout, 70_000);
});

test("telegram download parent validation rejects replaced directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-download-parent-"));
  const inbox = path.join(root, "remote-codex-inbox");
  fs.mkdirSync(inbox);
  const destination = path.join(inbox, "file.txt");
  const expectedParent = fs.realpathSync(inbox);

  assert.equal(assertStableDestinationParent(destination, expectedParent), expectedParent);
  fs.rmSync(inbox, { recursive: true, force: true });
  fs.symlinkSync(os.tmpdir(), inbox);
  assert.throws(() => assertStableDestinationParent(destination, expectedParent), /symlinked Telegram download directory|directory changed/);
});

test("incoming Telegram files are detected", () => {
  assert.deepEqual(extractIncomingFile({ message_id: 1, document: { file_id: "file-1", file_name: "../report?.pdf", file_size: 42 } }), {
    fileId: "file-1",
    filename: "../report?.pdf",
    size: 42,
    kind: "document",
  });
  assert.equal(extractIncomingFile({ message_id: 2, photo: [{ file_id: "small", file_size: 10 }, { file_id: "large", file_size: 20 }] }).fileId, "large");
});
