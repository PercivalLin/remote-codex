import type { Job } from "../types";

export interface PendingApproval {
  key: string;
  job: Job;
  chatId: string;
  method: string;
  params: any;
  messageId?: number;
  resolve: (value: any) => void;
  timeout: NodeJS.Timeout;
}
