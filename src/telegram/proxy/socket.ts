import net from "node:net";
import tls from "node:tls";
import type { Config } from "../../types";

export function connectProxySocket(proxy: URL): Promise<net.Socket> {
  const port = Number(proxy.port || (proxy.protocol === "https:" ? 443 : 80));
  const host = proxy.hostname;
  const socket = proxy.protocol === "https:" ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  return waitForSocketConnect(socket);
}

export function connectTlsOverSocket(socket: net.Socket, servername: string, config: Config): Promise<tls.TLSSocket> {
  const tlsSocket = tls.connect({ socket, servername, rejectUnauthorized: config.telegramProxyTlsRejectUnauthorized, ALPNProtocols: ["http/1.1"] });
  return waitForSocketConnect(tlsSocket, "secureConnect") as Promise<tls.TLSSocket>;
}

export function waitForSocketConnect<T extends net.Socket>(socket: T, eventName = "connect"): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timed out connecting to Telegram proxy."));
    }, 20_000);
    const cleanup = () => {
      clearTimeout(timeout);
      socket.off(eventName, onConnect);
      socket.off("error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    timeout.unref();
    socket.once(eventName, onConnect);
    socket.once("error", onError);
  });
}

export function readHttpHead(socket: net.Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);
    const timeout = setTimeout(() => {
      cleanup();
      socket.destroy();
      reject(new Error("Timed out waiting for proxy CONNECT response."));
    }, 20_000);
    const cleanup = () => {
      clearTimeout(timeout);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("end", onEnd);
    };
    const onData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd !== -1) {
        const rest = buffer.slice(headerEnd + 4);
        cleanup();
        if (rest.length > 0) socket.unshift(rest);
        resolve(buffer.slice(0, headerEnd).toString("latin1"));
      }
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onEnd = () => {
      cleanup();
      reject(new Error("Proxy closed before CONNECT response completed."));
    };
    timeout.unref();
    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("end", onEnd);
  });
}

export class SocketReader {
  private buffer = Buffer.alloc(0);
  private waiter: any = null;
  private readonly onData = (chunk: Buffer) => {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    this.resolveWaiter();
  };
  private readonly onError = (error: Error) => this.rejectWaiter(error);
  private readonly onEnd = () => this.rejectWaiter(new Error("Proxy closed the connection."));

  constructor(private readonly socket: net.Socket) {
    this.socket.on("data", this.onData);
    this.socket.once("error", this.onError);
    this.socket.once("end", this.onEnd);
  }

  readExact(length: number): Promise<Buffer> {
    if (this.buffer.length >= length) {
      const result = this.buffer.slice(0, length);
      this.buffer = this.buffer.slice(length);
      return Promise.resolve(result);
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.waiter = null;
        this.socket.destroy();
        reject(new Error("Timed out waiting for SOCKS5 proxy response."));
      }, 20_000);
      timeout.unref();
      this.waiter = { length, resolve, reject, timeout };
    });
  }

  resolveWaiter(): void {
    if (!this.waiter || this.buffer.length < this.waiter.length) return;
    const waiter = this.waiter;
    this.waiter = null;
    clearTimeout(waiter.timeout);
    const result = this.buffer.slice(0, waiter.length);
    this.buffer = this.buffer.slice(waiter.length);
    waiter.resolve(result);
  }

  rejectWaiter(error: Error): void {
    if (!this.waiter) return;
    const waiter = this.waiter;
    this.waiter = null;
    clearTimeout(waiter.timeout);
    waiter.reject(error);
  }

  detach(): void {
    if (this.waiter) clearTimeout(this.waiter.timeout);
    this.waiter = null;
    this.socket.off("data", this.onData);
    this.socket.off("error", this.onError);
    this.socket.off("end", this.onEnd);
    if (this.buffer.length > 0) {
      this.socket.unshift(this.buffer);
      this.buffer = Buffer.alloc(0);
    }
  }
}
