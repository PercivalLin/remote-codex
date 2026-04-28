import net from "node:net";
import { connectProxySocket, readHttpHead, SocketReader } from "./socket";

export async function connectProxyTunnel(proxy: URL, targetHost: string, targetPort: number): Promise<net.Socket> {
  if (proxy.protocol === "http:" || proxy.protocol === "https:") return connectHttpProxyTunnel(proxy, targetHost, targetPort);
  if (proxy.protocol === "socks5:" || proxy.protocol === "socks5h:") return connectSocks5Tunnel(proxy, targetHost, targetPort);
  throw new Error(`Unsupported Telegram proxy protocol '${proxy.protocol}'.`);
}

async function connectHttpProxyTunnel(proxy: URL, targetHost: string, targetPort: number): Promise<net.Socket> {
  const socket = await connectProxySocket(proxy);
  const auth = formatProxyAuthorization(proxy);
  const headers = [`CONNECT ${targetHost}:${targetPort} HTTP/1.1`, `Host: ${targetHost}:${targetPort}`, "Connection: close"];
  if (auth) headers.push(`Proxy-Authorization: ${auth}`);
  socket.write(`${headers.join("\r\n")}\r\n\r\n`);
  const responseHead = await readHttpHead(socket);
  const statusLine = responseHead.split(/\r?\n/, 1)[0] || "";
  const match = statusLine.match(/^HTTP\/\d(?:\.\d)?\s+(\d+)/i);
  const statusCode = match ? Number(match[1]) : 0;
  if (statusCode < 200 || statusCode >= 300) {
    socket.destroy();
    throw new Error(`Telegram proxy CONNECT failed: ${statusLine || "no response"}`);
  }
  return socket;
}

async function connectSocks5Tunnel(proxy: URL, targetHost: string, targetPort: number): Promise<net.Socket> {
  const socket = await connectProxySocket(proxy);
  const reader = new SocketReader(socket);
  const username = decodeURIComponent(proxy.username || "");
  const password = decodeURIComponent(proxy.password || "");
  const authMethods = username || password ? [0x00, 0x02] : [0x00];
  socket.write(Buffer.from([0x05, authMethods.length, ...authMethods]));
  const greeting = await reader.readExact(2);
  if (greeting[0] !== 0x05 || greeting[1] === 0xff) {
    reader.detach();
    socket.destroy();
    throw new Error("SOCKS5 proxy rejected authentication methods.");
  }
  if (greeting[1] === 0x02) {
    const userBuffer = Buffer.from(username);
    const passwordBuffer = Buffer.from(password);
    if (userBuffer.length > 255 || passwordBuffer.length > 255) throw new Error("SOCKS5 proxy credentials are too long.");
    socket.write(Buffer.concat([Buffer.from([0x01, userBuffer.length]), userBuffer, Buffer.from([passwordBuffer.length]), passwordBuffer]));
    const authResponse = await reader.readExact(2);
    if (authResponse[1] !== 0x00) {
      reader.detach();
      socket.destroy();
      throw new Error("SOCKS5 proxy authentication failed.");
    }
  }
  const hostBuffer = Buffer.from(targetHost);
  if (hostBuffer.length > 255) throw new Error("SOCKS5 target host is too long.");
  socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuffer.length]), hostBuffer, Buffer.from([(targetPort >> 8) & 0xff, targetPort & 0xff])]));
  const header = await reader.readExact(4);
  if (header[0] !== 0x05 || header[1] !== 0x00) {
    reader.detach();
    socket.destroy();
    throw new Error(`SOCKS5 proxy connect failed with code ${header[1]}.`);
  }
  const addressLength = header[3] === 0x01 ? 4 : header[3] === 0x04 ? 16 : (await reader.readExact(1))[0];
  await reader.readExact(addressLength + 2);
  reader.detach();
  return socket;
}

function formatProxyAuthorization(proxy: URL): string {
  if (!proxy.username && !proxy.password) return "";
  const credentials = `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`;
  return `Basic ${Buffer.from(credentials).toString("base64")}`;
}
