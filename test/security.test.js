const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { tailText } = require("../dist/logs.js");
const { ApprovalManager } = require("../dist/approvals.js");
const { loadConfig } = require("../dist/config.js");
const { assertStableDestinationParent, moveDownloadedFileIntoWorkspace } = require("../dist/telegram/index.js");
const {
  buildApprovalResponse,
  prepareIncomingWorkspaceFile,
  resolveWorkspaceFile,
  sanitizeFilename,
  unquotePath,
} = require("../dist/security.js");
const { formatBytes } = require("../dist/utils.js");

test("resolveWorkspaceFile accepts only real files inside the workspace", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-test-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-outside-"));
  const project = { alias: "test", workdir: root };
  const insidePath = path.join(root, "report.txt");
  const outsidePath = path.join(outside, "secret.txt");

  fs.writeFileSync(insidePath, "ok");
  fs.writeFileSync(outsidePath, "nope");
  fs.symlinkSync(outsidePath, path.join(root, "secret-link.txt"));

  const file = resolveWorkspaceFile(project, "report.txt", 100);
  assert.equal(file.realPath, fs.realpathSync(insidePath));
  assert.equal(file.relativePath, "report.txt");

  assert.throws(() => resolveWorkspaceFile(project, "../secret.txt", 100), /只能上传当前工作区内|文件不存在/);
  assert.throws(() => resolveWorkspaceFile(project, "secret-link.txt", 100), /只能上传当前工作区内/);
  assert.throws(() => resolveWorkspaceFile(project, "report.txt", 1), /文件太大/);
});

test("upload path helpers handle simple quoted paths and sizes", () => {
  assert.equal(unquotePath("\"docs/report.pdf\""), "docs/report.pdf");
  assert.equal(unquotePath("'docs/report.pdf'"), "docs/report.pdf");
  assert.equal(formatBytes(1024 * 1024), "1.0 MiB");
  assert.equal(tailText("a\nb\nc\n", 2), "b\nc");
  assert.equal(sanitizeFilename("../My Report?.pdf"), "My-Report_.pdf");
});

test("incoming Telegram files are saved inside workspace inbox", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-incoming-"));
  const target = prepareIncomingWorkspaceFile({ alias: "test", workdir: root }, "../report?.pdf");
  assert.match(target.relativePath, /^remote-codex-inbox\//);
  assert.ok(target.realPath.startsWith(fs.realpathSync(root)));
  assert.equal(target.parentRealPath, fs.realpathSync(path.join(root, "remote-codex-inbox")));
  assert.equal(path.basename(target.realPath).includes("report_"), true);
});

test("incoming Telegram download staging moves only into a stable inbox", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-incoming-move-"));
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-move-"));
  const target = prepareIncomingWorkspaceFile({ alias: "test", workdir: root }, "report.txt");
  const tempPath = path.join(configDir, "download.tmp");
  fs.writeFileSync(tempPath, "hello", { mode: 0o600 });
  const parentStat = fs.lstatSync(path.dirname(target.realPath));
  const parent = {
    realPath: assertStableDestinationParent(target.realPath, target.parentRealPath),
    dev: parentStat.dev,
    ino: parentStat.ino,
  };

  moveDownloadedFileIntoWorkspace(tempPath, target.realPath, parent);

  assert.equal(fs.readFileSync(target.realPath, "utf8"), "hello");
  assert.equal(fs.existsSync(tempPath), false);
  assert.equal(fs.statSync(target.realPath).mode & 0o777, 0o600);
});

test("incoming Telegram download staging rejects changed inbox identity", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-incoming-change-"));
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-change-"));
  const target = prepareIncomingWorkspaceFile({ alias: "test", workdir: root }, "report.txt");
  const tempPath = path.join(configDir, "download.tmp");
  fs.writeFileSync(tempPath, "hello", { mode: 0o600 });
  const parentStat = fs.lstatSync(path.dirname(target.realPath));
  const parent = {
    realPath: fs.realpathSync(path.dirname(target.realPath)),
    dev: parentStat.dev + 1,
    ino: parentStat.ino,
  };

  assert.throws(() => moveDownloadedFileIntoWorkspace(tempPath, target.realPath, parent), /directory changed/);
  assert.equal(fs.existsSync(target.realPath), false);
  assert.equal(fs.readFileSync(tempPath, "utf8"), "hello");
});

test("approval responses stay one-shot and fail closed", () => {
  assert.deepEqual(
    buildApprovalResponse({ method: "item/commandExecution/requestApproval", params: { availableDecisions: ["accept"] } }, "accept"),
    { decision: "accept" }
  );
  assert.deepEqual(
    buildApprovalResponse({ method: "item/commandExecution/requestApproval", params: { availableDecisions: ["approveForSession"] } }, "accept"),
    { decision: "decline" }
  );
});

test("approval manager declines when Telegram approval message cannot be sent", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-approval-send-fail-"));
  const config = loadConfig(
    {
      telegram: { botToken: "123456:secret" },
      codex: { workdir: root, approvalPolicy: "on-request" },
    },
    path.join(root, "config.json")
  );
  const manager = new ApprovalManager(config, {
    sendMessage: async () => {
      throw new Error("network down");
    },
  });
  const result = await manager.handleAppServerRequest(
    { id: "job", chatId: "chat-1", prompt: "x", mode: "new", project: config.projects.get("default"), createdAt: new Date() },
    { method: "item/commandExecution/requestApproval", params: { availableDecisions: ["accept"] } }
  );
  assert.deepEqual(result, { decision: "decline" });
});

function makeApprovalHarness(fileConfig = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-approval-harness-"));
  const config = loadConfig(
    {
      language: "en",
      telegram: { botToken: "123456:secret" },
      codex: { workdir: root, approvalPolicy: "on-request", ...(fileConfig.codex || {}) },
    },
    path.join(root, "config.json")
  );
  const telegram = {
    sent: [],
    answers: [],
    edits: [],
    markups: [],
    async sendMessage(chatId, text, options) {
      this.sent.push({ chatId, text, options });
      return [{ message_id: 99 }];
    },
    async answerCallbackQuery(callbackId, text, showAlert = false) {
      this.answers.push({ callbackId, text, showAlert });
    },
    async editMessageText(chatId, messageId, text) {
      this.edits.push({ chatId, messageId, text });
    },
    async editMessageReplyMarkup(chatId, messageId, replyMarkup) {
      this.markups.push({ chatId, messageId, replyMarkup });
    },
  };
  const manager = new ApprovalManager(config, telegram);
  const job = { id: "job", chatId: "chat-1", prompt: "x", mode: "new", project: config.projects.get("default"), createdAt: new Date() };
  return { config, telegram, manager, job };
}

function firstApprovalCallbackData(telegram, action = "accept") {
  const buttons = telegram.sent[0].options.reply_markup.inline_keyboard.flat();
  return buttons.find((button) => button.callback_data.endsWith(`:${action}`)).callback_data;
}

function flushAsyncWork() {
  return new Promise((resolve) => setImmediate(resolve));
}

test("approval manager resolves allowed callback once and clears buttons", async () => {
  const { telegram, manager, job } = makeApprovalHarness();
  const pending = manager.handleAppServerRequest(job, {
    method: "item/commandExecution/requestApproval",
    params: { command: "npm test", availableDecisions: ["accept"] },
  });
  await flushAsyncWork();

  const handled = await manager.handleCallbackQuery(
    { id: "cb-1", data: firstApprovalCallbackData(telegram), message: { chat: { id: "chat-1" } }, from: { id: "owner" } },
    (chatId) => chatId === "chat-1",
    (userId) => userId === "owner"
  );

  assert.equal(handled, true);
  assert.deepEqual(await pending, { decision: "accept" });
  assert.equal(telegram.answers.at(-1).text, "Allowed once");
  assert.match(telegram.edits.at(-1).text, /Result: Allowed once/);
  assert.equal(telegram.markups.at(-1).replyMarkup, null);
});

test("approval manager rejects unauthorized users without consuming pending approval", async () => {
  const { telegram, manager, job } = makeApprovalHarness();
  const pending = manager.handleAppServerRequest(job, {
    method: "item/commandExecution/requestApproval",
    params: { command: "npm test", availableDecisions: ["accept"] },
  });
  await flushAsyncWork();
  const data = firstApprovalCallbackData(telegram);

  await manager.handleCallbackQuery(
    { id: "cb-1", data, message: { chat: { id: "chat-1" } }, from: { id: "intruder" } },
    (chatId) => chatId === "chat-1",
    (userId) => userId === "owner"
  );
  assert.equal(telegram.answers.at(-1).showAlert, true);
  assert.match(telegram.answers.at(-1).text, /not allowed/);

  await manager.handleCallbackQuery(
    { id: "cb-2", data, message: { chat: { id: "chat-1" } }, from: { id: "owner" } },
    (chatId) => chatId === "chat-1",
    (userId) => userId === "owner"
  );
  assert.deepEqual(await pending, { decision: "accept" });
});

test("approval manager declines pending approvals when a job ends", async () => {
  const { telegram, manager, job } = makeApprovalHarness();
  const pending = manager.handleAppServerRequest(job, {
    method: "item/fileChange/requestApproval",
    params: { path: "README.md" },
  });
  await flushAsyncWork();

  manager.cancelPendingApprovalsForJob(job, "Task ended");

  assert.deepEqual(await pending, { decision: "decline" });
  await flushAsyncWork();
  assert.match(telegram.edits.at(-1).text, /Result: Task ended/);
  assert.equal(telegram.markups.at(-1).replyMarkup, null);
});
