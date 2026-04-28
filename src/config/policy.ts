import type { Language } from "../types";

export function describeApprovalPolicy(policy: string, language: Language = "en"): string {
  const zh = language === "zh";
  switch (policy) {
    case "never":
      return zh
        ? "Codex 不会向 Telegram 请求审批；授权会话发起的任务会按当前沙箱策略直接执行。"
        : "Codex will not request approvals in Telegram. Tasks from authorized chats run under the configured sandbox policy.";
    case "on-request":
      return zh
        ? "Codex 需要命令、文件修改或额外权限时，会通过 Telegram 按钮请求一次性允许或拒绝。"
        : "Codex will ask Telegram for a one-time allow or deny decision when it needs commands, file changes, or extra permissions.";
    case "on-failure":
      return zh
        ? "Codex 会先在沙箱内尝试，失败后再请求升级审批。"
        : "Codex will try inside the sandbox first, then request approval to escalate after failure.";
    case "untrusted":
      return zh
        ? "Codex 会用更保守的未信任输入策略处理远程任务。"
        : "Codex will treat remote tasks with a more conservative untrusted-input policy.";
    default:
      return zh
        ? "未知审批策略；建议改为 never、on-request、on-failure 或 untrusted。"
        : "Unknown approval policy. Use never, on-request, on-failure, or untrusted.";
  }
}
