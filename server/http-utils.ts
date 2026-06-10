import type { IncomingMessage } from "node:http";

export async function readJsonBody<T>(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
}

export function getOriginFromHeaders(headers: Record<string, string | string[] | undefined>) {
  const host = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const forwardedProto = Array.isArray(headers["x-forwarded-proto"])
    ? headers["x-forwarded-proto"][0]
    : headers["x-forwarded-proto"];

  const protocol = forwardedProto || (host?.includes("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol}://${host || "localhost:5173"}`;
}

export function parseMaybeJson<T>(value: unknown) {
  if (typeof value === "string") {
    return JSON.parse(value) as T;
  }
  return value as T;
}