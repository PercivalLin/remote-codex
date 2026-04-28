import crypto from "node:crypto";

export function makeApprovalKey(): string {
  return crypto.randomBytes(12).toString("base64url");
}

export function parseApprovalCallbackData(data: string): { approvalKey: string; action: string } | null {
  if (!data.startsWith("rca:")) return null;
  const [, approvalKey, action] = data.split(":");
  return { approvalKey, action };
}
