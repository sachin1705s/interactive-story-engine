/**
 * Story writing. Three ways to reach a model:
 *
 *  - "anthropic": the Claude API through the official SDK, with an API key.
 *  - "openai":    any OpenAI-compatible chat endpoint (base URL, key, model).
 *  - "claude-cli": the Claude Code CLI in headless mode (`claude -p`), which
 *    uses the login on this machine. Local only; a hosted build has no CLI.
 *
 * A request may carry its own connection (the hosted site asks the visitor
 * for one). It is held for that request only and never stored.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import Anthropic from "@anthropic-ai/sdk";

export interface LlmConnection {
  provider: "anthropic" | "openai";
  apiKey: string;
  model?: string;
  /** OpenAI-compatible endpoints only, e.g. https://api.openai.com/v1 */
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
  const provider = c.provider === "openai" ? "openai" : "anthropic";
  const model = typeof c.model === "string" && c.model.trim() ? c.model.trim() : undefined;
  let baseUrl: string | undefined;
  if (provider === "openai") {
    baseUrl = typeof c.baseUrl === "string" ? c.baseUrl.trim().replace(/\/$/, "") : "";
    if (!/^https:\/\//.test(baseUrl)) throw new Error("The model endpoint must be an https URL.");
    if (!model) throw new Error("Name the model to use on that endpoint.");
  }
  return { provider, apiKey, model, baseUrl };
}

/** From the environment, for a deployment that brings its own key. */
function envConnection(): LlmConnection | undefined {
  if (process.env.INKFORK_LLM_URL) {
    return {
      provider: "openai",
      baseUrl: process.env.INKFORK_LLM_URL.replace(/\/$/, ""),
      apiKey: process.env.INKFORK_LLM_KEY ?? "",
      model: process.env.INKFORK_LLM_MODEL,
    };
  }
  if (process.env.ANTHROPIC_API_KEY) return { provider: "anthropic", apiKey: process.env.ANTHROPIC_API_KEY };
  return undefined;
}

/** True when a story can be written without the caller supplying a connection. */
export const hasDefaultModel = () => !!envConnection() || !process.env.VERCEL;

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
      model: c.model || "claude-opus-5-5",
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
  const res = await fetch(`${c.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(c.apiKey ? { authorization: `Bearer ${c.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: c.model,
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
  if (res.status === 401 || res.status === 403) throw new Fatal("That API key was not accepted by the model endpoint.");
  if (res.status === 400 || res.status === 404) {
    throw new Fatal(`The model endpoint rejected the request (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
  if (!res.ok) throw new Error(`model endpoint answered ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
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
    throw new Error("No story model is connected. Add a Claude API key or a model endpoint.");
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
