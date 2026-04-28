const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { loadConfig } = require("../dist/config.js");
const { WorkspaceFileTransfer } = require("../dist/jobs/file-transfer.js");
const { StateStore } = require("../dist/state.js");

function makeTransferHarness(fileConfig = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-transfer-"));
  const config = loadConfig(
    {
      language: "en",
      telegram: { botToken: "123456:secret", maxUploadBytes: 1024 * 1024, ...(fileConfig.telegram || {}) },
      codex: { workdir: root, statePath: path.join(root, "state.json"), ...(fileConfig.codex || {}) },
    },
    path.join(root, "config.json")
  );
  const state = new StateStore(config);
  const telegram = {
    messages: [],
    documents: [],
    downloads: [],
    async sendMessage(chatId, text) {
      this.messages.push({ chatId, text });
      return [{ message_id: this.messages.length }];
    },
    async sendDocument(chatId, filePath, options) {
      this.documents.push({ chatId, filePath, options });
    },
    async getFile(fileId) {
      return { file_path: `documents/${fileId}.txt`, file_size: 12 };
    },
    async downloadFile(filePath, destinationPath, maxBytes, expectedParentRealPath) {
      this.downloads.push({ filePath, destinationPath, maxBytes, expectedParentRealPath });
      fs.writeFileSync(destinationPath, "downloaded", { mode: 0o600 });
      return 10;
    },
  };
  const enqueued = [];
  const transfer = new WorkspaceFileTransfer(config, telegram, state, (chatId, prompt, mode) => enqueued.push({ chatId, prompt, mode }));
  return { root, config, telegram, enqueued, transfer };
}

test("workspace file transfer uploads workspace files to Telegram", async () => {
  const { root, telegram, transfer } = makeTransferHarness();
  const reportPath = path.join(root, "report.md");
  fs.writeFileSync(reportPath, "# Report\n");

  await transfer.uploadWorkspaceDocument("chat-1", "report.md");

  assert.equal(telegram.documents.length, 1);
  assert.equal(telegram.documents[0].filePath, fs.realpathSync(reportPath));
  assert.equal(telegram.documents[0].options.filename, "report.md");
  assert.match(telegram.documents[0].options.caption, /Workspace: default/);
  assert.match(telegram.messages.at(-1).text, /Uploaded: report.md/);
});

test("workspace file transfer saves Telegram files and enqueues caption tasks", async () => {
  const { root, telegram, enqueued, transfer } = makeTransferHarness();

  await transfer.receiveTelegramFile("chat-1", { fileId: "file-1", filename: "notes.txt", size: 12, kind: "document" }, "/codex summarize it");

  assert.equal(telegram.downloads.length, 1);
  assert.match(telegram.downloads[0].destinationPath, /remote-codex-inbox/);
  assert.equal(telegram.downloads[0].expectedParentRealPath, fs.realpathSync(path.join(root, "remote-codex-inbox")));
  assert.equal(enqueued.length, 1);
  assert.equal(enqueued[0].chatId, "chat-1");
  assert.equal(enqueued[0].mode, "new");
  assert.match(enqueued[0].prompt, /summarize it/);
  assert.match(enqueued[0].prompt, /remote-codex-inbox/);
});

test("workspace file transfer reports upload errors without sending documents", async () => {
  const { telegram, transfer } = makeTransferHarness();

  await transfer.uploadWorkspaceDocument("chat-1", "../missing.txt");

  assert.equal(telegram.documents.length, 0);
  assert.match(telegram.messages.at(-1).text, /Cannot upload/);
});
