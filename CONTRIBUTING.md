# Contributing

Thanks for improving Remote Codex. Keep changes small, testable, and focused on the bridge's core job: accepting trusted remote messages, running Codex in a whitelisted local workspace, and returning the result.

## Development

```bash
npm install
npm run build
npm test
node dist/cli.js doctor
node dist/cli.js config validate
node dist/cli.js logs
node dist/cli.js workspaces
node dist/cli.js workspaces add demo /absolute/path/to/demo
```

Use local simulation before testing Telegram:

```bash
node dist/cli.js simulate "请只回复一句：ok"
```

## Pull Requests

- Do not commit `.remote-codex/`, logs, or local session files.
- Do not commit `~/.remote-codex/config.json`, Telegram tokens, or generated local logs.
- Keep workspace paths in examples generic or clearly marked as examples.
- Prefer `app-server` behavior when adding Codex features; keep `exec` as a fallback path.
- Add documentation when a change affects installation, security boundaries, or Codex App visibility.
- Run `npm test` before opening a PR.

## Security

Remote Codex is intentionally conservative. Do not add features that execute remote text as shell commands, weaken the workspace whitelist, or enable `danger-full-access`.
