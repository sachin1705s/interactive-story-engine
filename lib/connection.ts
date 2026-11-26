/**
 * Browser-side: the visitor's story-model connection and studio code.
 * Kept in this browser's localStorage and sent with each writing request.
 * The server uses them for that request and does not store them.
 */
export interface Connection {
  provider: "anthropic" | "openai";
  apiKey: string;
  model: string;
  baseUrl: string;
  code: string;
}

export const EMPTY: Connection = { provider: "anthropic", apiKey: "", model: "", baseUrl: "", code: "" };
const KEY = "inkfork:connection";

export function loadConnection(): Connection {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

export function saveConnection(c: Connection) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
}

/** Headers and body fields for a request that may write. */
export function writeRequest(c: Connection, body: Record<string, unknown>): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json", ...(c.code ? { "x-inkfork-code": c.code } : {}) },
    body: JSON.stringify({
      ...body,
      ...(c.apiKey ? { llm: { provider: c.provider, apiKey: c.apiKey, model: c.model, baseUrl: c.baseUrl } } : {}),
    }),
  };
}
