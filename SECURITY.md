# Security Policy

Remote Codex is a local bridge for trusted Telegram chats. It is not designed to expose a shell or a public API.

## Supported Versions

Security fixes target the latest `main` branch until releases are introduced.

## Reporting

Please report security issues privately to the maintainer before posting public details. Include:

- affected version or commit
- configuration involved
- steps to reproduce
- expected impact

## Security Boundaries

- Only chat ids in `telegram.allowedChatIds` can run Codex tasks.
- `telegram.allowedUserIds` can additionally restrict the Telegram sender,
  which is recommended for group chats.
- `telegram.proxy.url` should point to a trusted local or private proxy. Anyone
  controlling that proxy can observe connection metadata for Telegram API calls.
- Keep `telegram.proxy.tlsRejectUnauthorized=true` unless you deliberately
  trust a local proxy that intercepts HTTPS with its own certificate.
- Only paths in `codex.workdir` and `codex.projects` can be selected as workspaces.
- `telegram.allowWorkspaceManagement` defaults to `false`. If enabled, authorized
  Telegram chats can add existing directories or create new directories in the
  workspace allowlist, so only enable it for trusted one-person setups.
- `/upload` only sends real files inside the active workspace. Symlinks that
  resolve outside that workspace are refused.
- `codex.sandbox` accepts only `read-only` or `workspace-write`.
- Remote text is passed to Codex as a prompt, not executed as a shell command by this bridge.
- Telegram approval buttons only grant one request at a time. The bridge does
  not accept session-wide command rules or persistent network policy amendments
  through Telegram callbacks.
- Approval requests time out and fail closed.
- `~/.remote-codex/config.json`, Telegram tokens, logs, and local Codex session data must stay out of git.
