import https from "node:https";
import type { Config } from "../types";
import { connectTlsOverSocket } from "./proxy/socket";
import { connectProxyTunnel } from "./proxy/tunnels";

export class TelegramProxyAgent extends https.Agent {
  constructor(private readonly config: Config) {
    super({ keepAlive: false });
  }

  createConnection(options: any, callback?: (error: Error | null, socket?: any) => void): any {
    const host = options.host || options.hostname;
    const port = Number(options.port || 443);
    connectProxyTunnel(new URL(this.config.telegramProxyUrl), host, port)
      .then((socket) => connectTlsOverSocket(socket, options.servername || host, this.config))
      .then((socket) => callback?.(null, socket))
      .catch((error) => callback?.(error));
    return undefined as any;
  }
}
