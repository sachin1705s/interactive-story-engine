/**
 * Story writing. Four ways to reach a model:
 *
 *  - "anthropic": the Claude API through the official SDK, with an API key.
 *  - "openai" with no base URL: the OpenAI API, with an API key.
 *  - "openai" with a base URL: any other OpenAI-compatible chat endpoint.
 *  - "claude-cli": the Claude Code CLI in headless mode (`claude -p`), which
 *    uses the login on this machine. Local only; a hosted build has no CLI.
 *
 * Which of the first two a key belongs to is read from the key itself.
 *
 * A request may carry its own connection (the hosted site asks the visitor
 * for one). It is held for that request only and never stored.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MODEL, detectProvider, type Provider } from "./connection";

const OPENAI_URL = "https://api.openai.com/v1";

export interface LlmConnection {
  provider: Provider;
  apiKey: string;
  model?: string;
  /** Set for an OpenAI-compatible endpoint other than OpenAI's own. */
  baseUrl?: string;
}

export interface JsonCall {
  system: string;
  user: string;
  name: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
}

const context = new AsyncLocalStorage<LlmConnection>();

/** Run `fn` with a caller-supplied model connection. */
export const withLlm = <T>(connection: LlmConnection | undefined, fn: () => T): T =>
  connection ? context.run(connection, fn) : fn();

/** Validate the connection a client sent. Returns undefined when none was sent. */
export function parseConnection(input: unknown): LlmConnection | undefined {
  if (!input || typeof input !== "object") return undefined;
  const c = input as Record<string, unknown>;
  const apiKey = typeof c.apiKey === "string" ? c.apiKey.trim() : "";
  if (!apiKey) return undefined;
  const model = typeof c.model === "string" && c.model.trim() ? c.model.trim() : undefined;
  const baseUrl = typeof c.baseUrl === "string" ? c.baseUrl.trim().replace(/\/$/, "") : "";

  // A named endpoint wins over what the key looks like.
  if (baseUrl) {
    if (!/^https:\/\//.test(baseUrl)) throw new Error("The model endpoint must be an https URL.");
    if (!model) throw new Error("Name the model to use on that endpoint.");
    return { provider: "openai", apiKey, model, baseUrl };
  }
  const provider = detectProvider(apiKey);
  if (!provider) {
    throw new Error(
      "That key is not a Claude or OpenAI key. If it is for another service, add that service's base URL and model.",
    );
  }
  return { provider, apiKey, model };
}

/** From the environment, for a deployment that brings its own key. */
function envConnection(): LlmConnection | undefined {
  const env = process.env;
  const model = env.INKFORK_LLM_MODEL || undefined;
  if (env.INKFORK_LLM_URL) {
    return {
      provider: "openai",
      baseUrl: env.INKFORK_LLM_URL.replace(/\/$/, ""),
      apiKey: env.INKFORK_LLM_KEY ?? "",
      model,
    };
  }
  // One variable for either service: the key says which.
  const own = env.INKFORK_LLM_KEY?.trim();
  if (own) {
    const provider = detectProvider(own);
    if (!provider) throw new Fatal("INKFORK_LLM_KEY is not a Claude or OpenAI key. Set INKFORK_LLM_URL for another service.");
    return { provider, apiKey: own, model };
  }
  if (env.ANTHROPIC_API_KEY) return { provider: "anthropic", apiKey: env.ANTHROPIC_API_KEY, model };
  if (env.OPENAI_API_KEY) return { provider: "openai", apiKey: env.OPENAI_API_KEY, model };
  return undefined;
}

/** True when a story can be written without the caller supplying a connection. */
export function hasDefaultModel(): boolean {
  try {
    return !!envConnection() || !process.env.VERCEL;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseJson(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("model returned no JSON object");
  return JSON.parse(body.slice(start, end + 1));
}

/** Errors that will not get better by asking again. */
class Fatal extends Error {}

async function runAnthropic(call: JsonCall, c: LlmConnection): Promise<unknown> {
  const client = new Anthropic({ apiKey: c.apiKey });
  try {
    const response = await client.messages.create({
      model: c.model || DEFAULT_MODEL.anthropic,
      max_tokens: 16000,
      system: call.system,
      messages: [{ role: "user", content: call.user }],
      // Scenes are short and tightly specified; low effort keeps each one quick.
      output_config: { effort: "low", format: { type: "json_schema", schema: call.schema } },
    });
    if (response.stop_reason === "refusal") throw new Fatal("The model declined to write this.");
    const text = response.content.find((b) => b.type === "text");
    return parseJson(text?.type === "text" ? text.text : "");
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Fatal("That Claude API key was not accepted.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new Fatal("That Claude API key may not use this model.");
    if (e instanceof Anthropic.NotFoundError) throw new Fatal(`Claude does not know the model "${c.model}".`);
    if (e instanceof Anthropic.BadRequestError) throw new Fatal(`Claude rejected the request: ${e.message}`);
    throw e;
  }
}

async function runOpenAiCompatible(call: JsonCall, c: LlmConnection): Promise<unknown> {
  // OpenAI's own API when no endpoint is named.
  const own = !c.baseUrl;
  const model = c.model || DEFAULT_MODEL.openai;
  const where = own ? "OpenAI" : "the model endpoint";
  const res = await fetch(`${c.baseUrl || OPENAI_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(c.apiKey ? { authorization: `Bearer ${c.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      // Scenes are short and tightly specified; low effort keeps each one quick.
      ...(own && /^(gpt-5|o\d)/.test(model) ? { reasoning_effort: "low" } : {}),
      messages: [
        { role: "system", content: call.system },
        { role: "user", content: call.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: call.name, schema: call.schema, strict: true },
      },
    }),
    signal: AbortSignal.timeout(4 * 60_000),
  });
  if (res.status === 401) throw new Fatal(`That API key was not accepted by ${where}.`);
  if (res.status === 403) throw new Fatal(`That API key may not use ${model} on ${where}.`);
  if (res.status === 400 || res.status === 404) {
    const detail = (await res.text()).slice(0, 200);
    throw new Fatal(`${own ? "OpenAI" : "The model endpoint"} rejected the request (${res.status}): ${detail}`);
  }
  if (res.status === 429 && own) {
    // Out of quota does not get better by asking again; a rate limit does.
    const body = await res.text();
    if (body.includes("insufficient_quota")) throw new Fatal("That OpenAI account has no credit left.");
    throw new Error("OpenAI is rate limiting this key");
  }
  if (!res.ok) throw new Error(`${where} answered ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string; refusal?: string } }[] };
  if (data.choices?.[0]?.message?.refusal) throw new Fatal("The model declined to write this.");
  return parseJson(data.choices?.[0]?.message?.content ?? "");
}

function runClaudeCli(call: JsonCall): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.INKFORK_CLAUDE_BIN || "claude",
      [
        "-p",
        "--model",
        process.env.INKFORK_CLAUDE_MODEL || "sonnet",
        "--system-prompt",
        call.system,
        "--tools",
        "",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--no-session-persistence",
        "--output-format",
        "json",
        "--json-schema",
        JSON.stringify(call.schema),
      ],
      { cwd: tmpdir(), stdio: ["pipe", "pipe", "pipe"] },
    );

    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 4 * 60_000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Fatal(`could not start the claude CLI: ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const result = JSON.parse(out) as {
          is_error?: boolean;
          result?: string;
          structured_output?: unknown;
        };
        if (result.is_error) throw new Error(result.result || "claude reported an error");
        resolve(result.structured_output ?? parseJson(result.result ?? ""));
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        reject(new Error(`claude exited ${code}: ${(err || detail).trim().slice(0, 300)}`));
      }
    });
    child.stdin.end(call.user);
  });
}

export async function chatJson<T>(call: JsonCall): Promise<T> {
  const connection = context.getStore() ?? envConnection();
  if (!connection && process.env.VERCEL) {
    throw new Error("No story model is connected. Add a Claude or OpenAI API key.");
  }

  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const run = !connection
        ? runClaudeCli(call)
        : connection.provider === "anthropic"
          ? runAnthropic(call, connection)
          : runOpenAiCompatible(call, connection);
      return (await run) as T;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      if (e instanceof Fatal) break;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw new Error(lastError || `Story model call "${call.name}" failed`);
}
