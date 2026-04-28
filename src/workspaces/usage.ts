export function normalizeWorkspaceAction(action: string): string {
  const value = String(action || "list").trim();
  if (!value || value === "ls") return "list";
  if (value === "rm" || value === "delete") return "remove";
  if (value === "default" || value === "set-default") return "set-default";
  return value;
}

export function workspacesUsage(): string {
  return [
    "Usage:",
    "  remote-codex workspaces",
    "  remote-codex workspaces add <alias> <path>",
    "  remote-codex workspaces create <alias> <path>",
    "  remote-codex workspaces remove <alias>",
    "  remote-codex workspaces set-default <alias>",
  ].join("\n");
}
