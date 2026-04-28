const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { parseCliArgs } = require("../dist/cli.js");
const { loadServiceConfig } = require("../dist/cli/runtime.js");

test("CLI commands parse primary actions and prompt flags", () => {
  assert.equal(parseCliArgs(["init"]).command, "init");
  assert.equal(parseCliArgs(["doctor"]).command, "doctor");
  assert.equal(parseCliArgs(["telegram-test"]).command, "telegram-test");
  assert.equal(parseCliArgs(["workspaces"]).command, "workspaces");
  assert.deepEqual(parseCliArgs(["simulate", "--workspace", "test", "hello"]), {
    command: "simulate",
    project: "test",
    prompt: "hello",
  });
});

test("legacy command flags map to current commands", () => {
  assert.deepEqual(parseCliArgs(["--init"]), { command: "init", prompt: "" });
  assert.deepEqual(parseCliArgs(["--doctor", "--config", "/tmp/c.json"]), {
    command: "doctor",
    configPath: "/tmp/c.json",
    prompt: "",
  });
  assert.deepEqual(parseCliArgs(["--telegram-test"]), { command: "telegram-test", prompt: "" });
  assert.deepEqual(parseCliArgs(["--simulate", "hello"]), { command: "simulate", prompt: "hello" });
  assert.deepEqual(parseCliArgs(["--list-workspaces"]), { command: "workspaces", prompt: "" });
});

test("new CLI commands parse service config logs and workspace arguments", () => {
  assert.deepEqual(parseCliArgs(["service", "restart", "--config", "/tmp/c.json"]), {
    command: "service",
    serviceAction: "restart",
    configPath: "/tmp/c.json",
    prompt: "",
  });
  assert.deepEqual(parseCliArgs(["config", "validate", "--config", "/tmp/c.json"]), {
    command: "config",
    configAction: "validate",
    configPath: "/tmp/c.json",
    prompt: "",
  });
  assert.deepEqual(parseCliArgs(["config", "set", "codex.approvalPolicy", "on-request"]), {
    command: "config",
    configAction: "set",
    configArgs: ["codex.approvalPolicy", "on-request"],
    prompt: "",
  });
  assert.deepEqual(parseCliArgs(["logs", "err", "--tail", "20"]), {
    command: "logs",
    logsTarget: "err",
    tailLines: 20,
    prompt: "",
  });
  assert.deepEqual(parseCliArgs(["workspaces", "add", "app", "/tmp/app"]), {
    command: "workspaces",
    workspacesAction: "add",
    workspacesArgs: ["app", "/tmp/app"],
    prompt: "",
  });
});

test("service cleanup config loader falls back when config values are invalid", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-service-config-"));
  const configPath = path.join(root, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({ language: "fr" }), { mode: 0o600 });

  const config = loadServiceConfig(configPath);

  assert.equal(config.configPath, configPath);
  assert.equal(config.language, "en");
});
