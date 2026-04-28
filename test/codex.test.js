const assert = require("node:assert/strict");
const test = require("node:test");

const { buildCodexChildEnv } = require("../dist/codex/env.js");

test("codex child env keeps safe basics and strips common secrets", () => {
  const env = buildCodexChildEnv({
    PATH: "/usr/bin",
    HOME: "/Users/example",
    LANG: "en_US.UTF-8",
    LC_CTYPE: "UTF-8",
    TELEGRAM_BOT_TOKEN: "secret",
    OPENAI_API_KEY: "secret",
    HTTP_PROXY: "http://user:pass@127.0.0.1:7890",
    REMOTE_CODEX_CODEX_ENV_ALLOWLIST: "CUSTOM_VALUE",
    CUSTOM_VALUE: "explicit",
  });

  assert.equal(env.PATH, "/usr/bin");
  assert.equal(env.HOME, "/Users/example");
  assert.equal(env.LANG, "en_US.UTF-8");
  assert.equal(env.LC_CTYPE, "UTF-8");
  assert.equal(env.CUSTOM_VALUE, "explicit");
  assert.equal(env.TELEGRAM_BOT_TOKEN, undefined);
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.HTTP_PROXY, undefined);
  assert.equal(env.REMOTE_CODEX_CODEX_ENV_ALLOWLIST, undefined);
});
