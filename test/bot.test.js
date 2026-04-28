const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { RemoteCodexBot } = require("../dist/bot.js");
const { buildHelpMessage } = require("../dist/bot/help.js");
const {
  buildWorkspaceManagementDisabledMessage,
  parseTelegramWorkspaceMutation,
} = require("../dist/bot/workspace-messages.js");
const { loadConfig } = require("../dist/config.js");
const { StateStore } = require("../dist/state.js");

function makeBotHarness(fileConfig = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-bot-harness-"));
  const config = loadConfig(
    {
      language: "en",
      telegram: { botToken: "123456:secret", allowedChatIds: ["chat-1"], allowedUserIds: [], ...(fileConfig.telegram || {}) },
      codex: { workdir: root, projects: {}, defaultProject: "default", statePath: path.join(root, "state.json"), ...(fileConfig.codex || {}) },
      ...Object.fromEntries(Object.entries(fileConfig).filter(([key]) => !["telegram", "codex"].includes(key))),
    },
    path.join(root, "config.json")
  );
  const state = new StateStore(config);
  const sent = [];
  const jobs = {
    enqueued: [],
    statuses: [],
    canceled: [],
    approvalInfo: [],
    uploadHelp: [],
    uploads: [],
    received: [],
    enqueue(chatId, prompt, mode) {
      this.enqueued.push({ chatId, prompt, mode });
    },
    async sendStatus(chatId) {
      this.statuses.push(chatId);
    },
    async cancelCurrentJob(chatId) {
      this.canceled.push(chatId);
    },
    async sendApprovalInfo(chatId) {
      this.approvalInfo.push(chatId);
    },
    async sendUploadHelp(chatId) {
      this.uploadHelp.push(chatId);
    },
    async uploadWorkspaceDocument(chatId, requestedPath) {
      this.uploads.push({ chatId, requestedPath });
    },
    async receiveTelegramFile(chatId, incomingFile, captionText) {
      this.received.push({ chatId, incomingFile, captionText });
    },
  };
  const approvals = {
    callbacks: [],
    handleCallbackQuery: async (callbackQuery) => {
      approvals.callbacks.push(callbackQuery);
      return false;
    },
  };
  const telegram = {
    answers: [],
    sendMessage: async (chatId, text, options) => {
      sent.push({ chatId, text, options });
      return [{ message_id: sent.length }];
    },
    answerCallbackQuery: async (id, text) => telegram.answers.push({ id, text }),
  };
  const bot = new RemoteCodexBot(config, telegram, state, jobs, approvals);
  return { bot, config, jobs, sent, telegram };
}

test("telegram workspace management is opt-in and writes config", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-telegram-workspaces-"));
  const configPath = path.join(root, "config.json");
  const created = path.join(root, "created");

  fs.writeFileSync(
    configPath,
    JSON.stringify({
      telegram: { botToken: "123456:secret", allowedChatIds: ["chat-1"], allowWorkspaceManagement: true },
      codex: { workdir: root, projects: {}, defaultProject: "default", statePath: path.join(root, "state.json") },
    }, null, 2),
    { mode: 0o600 }
  );

  const config = loadConfig(JSON.parse(fs.readFileSync(configPath, "utf8")), configPath);
  const state = new StateStore(config);
  const sent = [];
  const bot = new RemoteCodexBot(
    config,
    { sendMessage: async (_chatId, text) => sent.push(text) },
    state,
    {},
    { handleCallbackQuery: async () => false }
  );

  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: `/workspaces create api ${created}` } });

  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  assert.equal(fs.statSync(created).isDirectory(), true);
  assert.equal(raw.codex.projects.api, created);
  assert.equal(state.getActiveProject("chat-1").alias, "api");
  assert.match(sent.at(-1), /Switched to workspace: api/);
});

test("bot allows /id before authorization and rejects unauthorized chats", async () => {
  const { bot, sent } = makeBotHarness({ telegram: { allowedChatIds: [] } });

  await bot.handleUpdate({ message: { chat: { id: "new-chat" }, from: { id: "user-1" }, text: "/id" } });
  assert.match(sent.at(-1).text, /chat id: new-chat/);
  assert.match(sent.at(-1).text, /user id: user-1/);

  await bot.handleUpdate({ message: { chat: { id: "new-chat" }, from: { id: "user-1" }, text: "/codex hello" } });
  assert.match(sent.at(-1).text, /not authorized/);
  assert.match(sent.at(-1).text, /new-chat/);
});

test("bot rejects unauthorized users in an authorized chat", async () => {
  const { bot, sent, jobs } = makeBotHarness({ telegram: { allowedChatIds: ["chat-1"], allowedUserIds: ["owner"] } });

  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "intruder" }, text: "/codex hello" } });

  assert.equal(jobs.enqueued.length, 0);
  assert.match(sent.at(-1).text, /not authorized/);
  assert.match(sent.at(-1).text, /intruder/);
});

test("bot routes codex commands, status, cancel, approval, and uploads", async () => {
  const { bot, jobs } = makeBotHarness();

  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/codex fix bug" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/continue keep going" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/status" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/cancel" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/approval" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/upload README.md" } });
  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "caption", document: { file_id: "file-1", file_name: "doc.txt", file_size: 10 } } });

  assert.deepEqual(jobs.enqueued, [
    { chatId: "chat-1", prompt: "fix bug", mode: "new" },
    { chatId: "chat-1", prompt: "keep going", mode: "resume" },
  ]);
  assert.deepEqual(jobs.statuses, ["chat-1"]);
  assert.deepEqual(jobs.canceled, ["chat-1"]);
  assert.deepEqual(jobs.approvalInfo, ["chat-1"]);
  assert.deepEqual(jobs.uploads, [{ chatId: "chat-1", requestedPath: "README.md" }]);
  assert.equal(jobs.received[0].incomingFile.fileId, "file-1");
  assert.equal(jobs.received[0].captionText, "caption");
});

test("bot rejects overlong prompts before enqueueing", async () => {
  const { bot, sent, jobs } = makeBotHarness({ codex: { maxPromptChars: 5 } });

  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/codex 123456" } });

  assert.equal(jobs.enqueued.length, 0);
  assert.match(sent.at(-1).text, /too long/);
});

test("telegram help follows configured language", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-language-"));
  const config = loadConfig(
    {
      language: "en",
      telegram: { botToken: "123456:secret", allowedChatIds: ["chat-1"] },
      codex: { workdir: root, projects: {}, defaultProject: "default", statePath: path.join(root, "state.json") },
    },
    path.join(root, "config.json")
  );
  const state = new StateStore(config);
  const sent = [];
  const bot = new RemoteCodexBot(
    config,
    { sendMessage: async (_chatId, text) => sent.push(text) },
    state,
    {},
    { handleCallbackQuery: async () => false }
  );

  await bot.handleUpdate({ message: { chat: { id: "chat-1" }, from: { id: "user-1" }, text: "/help" } });

  assert.match(sent.at(-1), /Remote Codex commands/);
  assert.match(sent.at(-1), /Start a new Codex task/);
  assert.doesNotMatch(sent.at(-1), /可用命令/);
});

test("bot helper modules format workspace commands by capability", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-bot-helpers-"));
  const config = loadConfig(
    {
      language: "en",
      telegram: { botToken: "123456:secret", allowedChatIds: ["chat-1"], allowWorkspaceManagement: false },
      codex: { workdir: root, projects: {}, defaultProject: "default", statePath: path.join(root, "state.json") },
    },
    path.join(root, "config.json")
  );

  assert.match(buildHelpMessage(config), /run remote-codex workspaces add/);
  assert.match(buildWorkspaceManagementDisabledMessage(config), /Adding workspaces from Telegram is not enabled/);
  assert.deepEqual(parseTelegramWorkspaceMutation("/workspaces add api /tmp/api"), {
    action: "add",
    args: ["api", "/tmp/api"],
  });
  assert.deepEqual(parseTelegramWorkspaceMutation("/workspace-create scratch /tmp/scratch"), {
    action: "create",
    args: ["scratch", "/tmp/scratch"],
  });

  config.allowTelegramWorkspaceManagement = true;
  assert.match(buildHelpMessage(config), /\/workspaces create <alias> <path>/);
});
