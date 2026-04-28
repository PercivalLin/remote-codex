const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { buildServicePlist, runServiceCommand, serviceLabelForConfigPath, servicePlistPath } = require("../dist/service.js");

test("service plist escapes XML-sensitive paths", () => {
  const configPath = "/tmp/remote<codex>/config\"file\".json";
  const plist = buildServicePlist(
    { configDir: "/tmp/remote&codex", configPath },
    "/opt/node&bin/node",
    "/tmp/remote-codex/dist/cli<main>.js",
    "/tmp/remote'codex/logs"
  );
  assert.match(plist, new RegExp(serviceLabelForConfigPath(configPath)));
  assert.match(plist, /\/tmp\/remote&amp;codex/);
  assert.match(plist, /\/tmp\/remote&lt;codex&gt;\/config&quot;file&quot;\.json/);
  assert.match(plist, /\/opt\/node&amp;bin\/node/);
  assert.match(plist, /\/tmp\/remote-codex\/dist\/cli&lt;main&gt;\.js/);
  assert.match(plist, /\/tmp\/remote&apos;codex\/logs\/out\.log/);
});

test("custom config paths get stable isolated launchd labels and plists", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-service-paths-"));
  const one = path.join(root, "one", "config.json");
  const two = path.join(root, "two", "config.json");

  assert.match(serviceLabelForConfigPath(one), /^local\.remote-codex\.[0-9a-f]{12}$/);
  assert.notEqual(serviceLabelForConfigPath(one), serviceLabelForConfigPath(two));
  assert.equal(path.basename(servicePlistPath(one)), `${serviceLabelForConfigPath(one)}.plist`);
});

test("service status uses config-specific label, plist, and logs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "remote-codex-service-status-"));
  const configPath = path.join(root, "profile", "config.json");
  const config = { configPath, configDir: path.dirname(configPath) };
  const calls = [];
  const lines = [];

  runServiceCommand("status", config, undefined, {
    getUid: () => 123,
    log: (line) => lines.push(line),
    spawnSync: (command, args) => {
      calls.push([command, args]);
      return { status: 0, stdout: "state = running\npid = 42\n", stderr: "" };
    },
  });

  const output = lines.join("\n");
  assert.deepEqual(calls[0], ["launchctl", ["print", `gui/123/${serviceLabelForConfigPath(configPath)}`]]);
  assert.match(output, new RegExp(`label=${serviceLabelForConfigPath(configPath)}`));
  assert.match(output, new RegExp(`plist=${escapeRegExp(servicePlistPath(configPath))}`));
  assert.match(output, new RegExp(`logs=${escapeRegExp(path.join(path.dirname(configPath), "logs"))}`));
  assert.match(output, /pid=42/);
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
