export interface TelegramIncomingFile {
  fileId: string;
  filename: string;
  size: number;
  kind: "document" | "photo";
}

export interface MultipartFile {
  fieldName: string;
  filePath: string;
  filename: string;
}

export interface TelegramHttpResponse {
  ok: boolean;
  status: number;
  statusText: string;
  payload: any;
}
