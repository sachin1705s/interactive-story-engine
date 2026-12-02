/**
 * Browser-side: the visitor's story-model connection and studio code.
 * Kept in this browser's localStorage and sent with each writing request.
 * The server uses them for that request and does not store them.
 */
export interface Connection {
  apiKey: string;
  /** Optional. Each service has a default. */
  model: string;
  /** Only for a key from some other OpenAI-compatible service. */
  baseUrl: string;
  code: string;
}

export const EMPTY: Connection = { apiKey: "", model: "", baseUrl: "", code: "" };

export type Provider = "anthropic" | "openai";

/**
 * Which service issued a key, read from its prefix. Claude keys start
 * `sk-ant-`. OpenAI keys start `sk-` followed by `proj-`, `svcacct-`,
 * `admin-` or, for the oldest ones, the key itself. Other services that
 * also use `sk-` (OpenRouter's `sk-or-`, for one) are left unrecognised,
 * and the caller has to name the endpoint.
 */
export function detectProvider(apiKey: string): Provider | undefined {
  const key = apiKey.trim();
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (/^sk-(proj|svcacct|admin|None)-/.test(key)) return "openai";
  if (/^sk-[A-Za-z0-9]{40,}$/.test(key)) return "openai";
  return undefined;
}

export const PROVIDER_NAME: Record<Provider, string> = { anthropic: "Claude", openai: "OpenAI" };
export const DEFAULT_MODEL: Record<Provider, string> = { anthropic: "claude-opus-5-5", openai: "gpt-5.6" };
const KEY = "inkfork:connection";

export function loadConnection(): Connection {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Connection>;
    return {
      apiKey: saved.apiKey ?? "",
      model: saved.model ?? "",
      baseUrl: saved.baseUrl ?? "",
      code: saved.code ?? "",
    };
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
      ...(c.apiKey ? { llm: { apiKey: c.apiKey, model: c.model, baseUrl: c.baseUrl } } : {}),
    }),
  };
}
