export function usageText(): string {
  return [
    "Usage:",
    "  remote-codex init [--config PATH]",
    "  remote-codex run [--config PATH]",
    "  remote-codex doctor [--config PATH]",
    "  remote-codex config [show|path|validate] [--config PATH]",
    "  remote-codex config get <key> [--config PATH]",
    "  remote-codex config set <key> <value> [--config PATH]",
    "  remote-codex config add <key> <value> [--config PATH]",
    "  remote-codex config remove <key> <value> [--config PATH]",
    "  remote-codex logs [paths|out|err|all] [--tail N]",
    "  remote-codex telegram-test [--config PATH]",
    "  remote-codex workspaces [--config PATH]",
    "  remote-codex workspaces add <alias> <path> [--config PATH]",
    "  remote-codex workspaces create <alias> <path> [--config PATH]",
    "  remote-codex workspaces remove <alias> [--config PATH]",
    "  remote-codex workspaces set-default <alias> [--config PATH]",
    "  remote-codex simulate [--workspace alias] [--continue] \"prompt\"",
    "  remote-codex service install|uninstall|start|stop|restart|status [--config PATH]",
  ].join("\n");
}

export function printUsage(): void {
  console.log(usageText());
}
