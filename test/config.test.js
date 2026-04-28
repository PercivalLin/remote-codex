const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { loadConfig, loadConfigFile, logDirForConfigPath, normalizeLanguage, parseApprovalPolicy, parseProjects, validateConfig, writeConfigFile } = require("../dist/config.js");
const { configSummaryLines, runConfigCommand } = require("../dist/config-command.js");

test("parseProjects always provides default and accepts aliases", () => {
  const projects = parseProjects({ main: "/tmp/main" }, "/tmp/default");
  assert.equal(projects.get("default").workdir, "/tmp/default");
  assert.equal(projects.get("main").workdir, "/tmp/main");
  assert.throws(() => parseApprovalPolicy("ask"), /approvalPolicy/);
  assert.equal(normalizeLanguage("zh-CN"), "zh");
  assert.equal(normalizeLanguage("en-US"), "en");
  assert.throws(() => normalizeLanguage("fr"), /language/);
});

test("config command edits common values without exposing secrets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-edit-"));
  const configPath = path.join(root, "config.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify({ codex: { workdir: root, defaultProject: "default", projects: {} } }, null, 2),
    { mode: 0o600 }
  );

  runConfigCommand("set", configPath, ["telegram.botToken", "123456:secret"]);
  runConfigCommand("set", configPath, ["language", "en"]);
  runConfigCommand("add", configPath, ["telegram.allowedChatIds", "123"]);
  runConfigCommand("set", configPath, ["telegram.allowWorkspaceManagement", "true"]);
  runConfigCommand("set", configPath, ["codex.approvalPolicy", "on-request"]);

  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  assert.equal(raw.language, "en");
  assert.equal(raw.telegram.botToken, "123456:secret");
  assert.deepEqual(raw.telegram.allowedChatIds, ["123"]);
  assert.equal(raw.telegram.allowWorkspaceManagement, true);
  assert.equal(raw.codex.approvalPolicy, "on-request");
  assert.equal(fs.statSync(configPath).mode & 0o777, 0o600);
});

test("config summary redacts secrets and keeps developer-facing fields", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-"));
  const config = loadConfig(
    {
      telegram: {
        botToken: "123456:secret",
        allowedChatIds: ["1", "2"],
        proxy: "http://user:pass@127.0.0.1:7890",
      },
      codex: {
        workdir: root,
        approvalPolicy: "on-request",
      },
    },
    path.join(root, "config.json")
  );
  const output = configSummaryLines(config).join("\n");
  assert.match(output, /telegram.token=configured/);
  assert.match(output, /telegram.allowedChatIds=2/);
  assert.match(output, /http:\/\/\*\*\*:\*\*\*@127\.0\.0\.1:7890\//);
  assert.doesNotMatch(output, /123456:secret/);
  assert.doesNotMatch(output, /user:pass/);
});

test("custom config path gets isolated default state and log paths", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-paths-"));
  const configPath = path.join(root, "profiles", "dev.json");
  const workdir = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-workdir-"));
  const config = loadConfig({ codex: { workdir } }, configPath);

  assert.equal(config.statePath, path.join(path.dirname(configPath), "state.json"));
  assert.equal(logDirForConfigPath(configPath), path.join(path.dirname(configPath), "logs"));
  assert.match(configSummaryLines(config).join("\n"), new RegExp(`logs=${escapeRegExp(path.join(path.dirname(configPath), "logs"))}`));
});

test("config validation rejects exec approvals and symlinked config files", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-safety-"));
  const configPath = path.join(root, "config.json");
  const config = loadConfig(
    {
      telegram: { botToken: "123456:secret" },
      codex: { workdir: root, executor: "exec", approvalPolicy: "on-request" },
    },
    configPath
  );
  assert.throws(() => validateConfig(config, { requireTelegram: true }), /executor=exec does not support Telegram approvals/);

  const target = path.join(root, "target.json");
  const symlink = path.join(root, "linked-config.json");
  fs.writeFileSync(target, JSON.stringify({ language: "en" }), { mode: 0o600 });
  fs.symlinkSync(target, symlink);
  assert.throws(() => loadConfigFile(symlink), /symlinked config file/);
  assert.throws(() => writeConfigFile(symlink, { language: "en" }), /symlinked config file/);
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("config file permissions are secured when loaded", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-mode-"));
  const configPath = path.join(root, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({ language: "en" }), { mode: 0o644 });

  assert.deepEqual(loadConfigFile(configPath), { language: "en" });
  assert.equal(fs.statSync(configPath).mode & 0o777, 0o600);
});

test("config get redacts proxy credentials", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-config-proxy-"));
  const configPath = path.join(root, "config.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify({ telegram: { proxy: { url: "http://user:pass@127.0.0.1:7890" } }, codex: { workdir: root } }, null, 2),
    { mode: 0o600 }
  );
  const originalLog = console.log;
  const lines = [];
  console.log = (line) => lines.push(String(line));
  try {
    runConfigCommand("get", configPath, ["telegram.proxy.url"]);
  } finally {
    console.log = originalLog;
  }
  assert.match(lines.join("\n"), /http:\/\/\*\*\*:\*\*\*@127\.0\.0\.1:7890\//);
  assert.doesNotMatch(lines.join("\n"), /user:pass/);
});
