const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { loadConfig } = require("../dist/config.js");
const { StateStore } = require("../dist/state.js");

test("state store reads and writes v2 chat project and thread maps", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-state-"));
  const statePath = path.join(root, "state.json");
  const config = loadConfig(
    {
      codex: {
        workdir: root,
        projects: { other: root },
        statePath,
      },
    },
    path.join(root, "config.json")
  );
  const state = new StateStore(config);
  state.setActiveProject("chat-1", "other");
  state.rememberThreadForJob(
    { id: "job", chatId: "chat-1", prompt: "x", mode: "new", project: config.projects.get("other"), createdAt: new Date() },
    "thread-1"
  );
  assert.equal(fs.statSync(statePath).mode & 0o777, 0o600);

  const reloaded = new StateStore(config);
  reloaded.load();
  assert.equal(reloaded.getActiveProject("chat-1").alias, "other");
  assert.equal(
    reloaded.getThreadIdForJob({ id: "job", chatId: "chat-1", prompt: "x", mode: "new", project: config.projects.get("other"), createdAt: new Date() }),
    "thread-1"
  );
});

test("state store refuses symlinked state file", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-state-symlink-"));
  const target = path.join(root, "target-state.json");
  const statePath = path.join(root, "state.json");
  fs.writeFileSync(target, "{}", { mode: 0o600 });
  fs.symlinkSync(target, statePath);
  const config = loadConfig(
    {
      codex: {
        workdir: root,
        statePath,
      },
    },
    path.join(root, "config.json")
  );
  const state = new StateStore(config);
  assert.throws(() => state.load(), /symlinked state file/);
  assert.throws(() => state.setActiveProject("chat-1", "default"), /symlinked state file/);
});

test("state store secures public state file permissions on load", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-state-mode-"));
  const statePath = path.join(root, "state.json");
  fs.writeFileSync(statePath, JSON.stringify({ chatProjects: {}, chatThreads: {} }), { mode: 0o644 });
  const config = loadConfig({ codex: { workdir: root, statePath } }, path.join(root, "config.json"));
  const state = new StateStore(config);

  state.load();
  assert.equal(fs.statSync(statePath).mode & 0o777, 0o600);
});
