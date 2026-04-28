const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { mutateWorkspaceConfig, runWorkspacesCommand } = require("../dist/workspaces.js");

test("workspace config mutations add create remove and set default", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-workspaces-"));
  const existing = path.join(root, "existing");
  const created = path.join(root, "created");
  fs.mkdirSync(existing);

  const configPath = path.join(root, "config.json");
  let fileConfig = { codex: { workdir: root, projects: {}, defaultProject: "default" } };

  let result = mutateWorkspaceConfig(fileConfig, configPath, "add", ["existing", existing]);
  fileConfig = result.config;
  assert.equal(fileConfig.codex.projects.existing, existing);

  result = mutateWorkspaceConfig(fileConfig, configPath, "create", ["created", created]);
  fileConfig = result.config;
  assert.equal(fs.existsSync(created), false);
  assert.equal(result.createPath, created);
  assert.equal(fileConfig.codex.projects.created, created);

  result = mutateWorkspaceConfig(fileConfig, configPath, "set-default", ["created"]);
  fileConfig = result.config;
  assert.equal(fileConfig.codex.defaultProject, "created");

  result = mutateWorkspaceConfig(fileConfig, configPath, "remove", ["created"]);
  fileConfig = result.config;
  assert.equal(fileConfig.codex.projects.created, undefined);
  assert.equal(fileConfig.codex.defaultProject, "default");
});

test("workspace CLI validates before writing config", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-workspaces-validate-"));
  const existing = path.join(root, "existing");
  const configPath = path.join(root, "config.json");
  fs.mkdirSync(existing);
  fs.writeFileSync(
    configPath,
    JSON.stringify({
      codex: {
        workdir: root,
        projects: { broken: path.join(root, "missing") },
        defaultProject: "default",
      },
    }, null, 2),
    { mode: 0o600 }
  );

  assert.throws(() => runWorkspacesCommand("add", ["existing", existing], configPath), /Project 'broken' path does not exist/);
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  assert.equal(raw.codex.projects.existing, undefined);
});

test("workspace create does not create directories before current config validates", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-workspaces-atomic-"));
  const created = path.join(root, "created");
  const configPath = path.join(root, "config.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify({
      codex: {
        workdir: root,
        projects: { broken: path.join(root, "missing") },
        defaultProject: "default",
      },
    }, null, 2),
    { mode: 0o600 }
  );

  assert.throws(() => runWorkspacesCommand("create", ["created", created], configPath), /Project 'broken' path does not exist/);
  assert.equal(fs.existsSync(created), false);
});

test("workspace mutations reject symlinked workspace directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-workspaces-symlink-"));
  const realWorkspace = path.join(root, "real");
  const linkedWorkspace = path.join(root, "linked");
  fs.mkdirSync(realWorkspace);
  fs.symlinkSync(realWorkspace, linkedWorkspace);

  assert.throws(
    () => mutateWorkspaceConfig({ codex: { workdir: root, projects: {}, defaultProject: "default" } }, path.join(root, "config.json"), "add", ["linked", linkedWorkspace]),
    /must not be a symlink/
  );
});
