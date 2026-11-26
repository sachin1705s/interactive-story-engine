import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

export interface Source {
  title: string;
  text: string;
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export function tidy(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Project Gutenberg plain text wraps the work in licence boilerplate. */
function stripGutenberg(text: string) {
  const start = text.match(/\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\n/i);
  const end = text.match(/\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (!start || !end || start.index === undefined || end.index === undefined) return text;
  return text.slice(start.index + start[0].length, end.index);
}

export async function fetchSource(rawUrl: string): Promise<Source> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("That is not a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https links can be read.");
  }

  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
    redirect: "follow",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`The page answered ${res.status}.`);

  const type = res.headers.get("content-type") ?? "";
  const body = await res.text();

  if (type.includes("text/plain")) {
    const text = tidy(stripGutenberg(body));
    // Gutenberg header, else a short first line, else let the model name it.
    const firstLine = text.split("\n")[0].trim();
    const title =
      // Some files start with a byte-order mark or indent the header.
      body.match(/^\uFEFF?\s*Title:\s*(.+)$/m)?.[1]?.trim() ||
      // A bare chapter numeral ("I", "1.") is not a title.
      (firstLine.length <= 80 && firstLine.length > 3 && !/^[\divxlc.\s]+$/i.test(firstLine) && !/^\[.*\]$/.test(firstLine) ? firstLine : "") ||
      "Untitled story";
    return { title, text };
  }
  if (!type.includes("html")) {
    throw new Error(`Cannot read ${type || "this kind of file"}; give a web page or a .txt link.`);
  }

  // Readability only needs a DOM; linkedom parses without running anything.
  const { document } = parseHTML(body);
  const article = new Readability(document as unknown as Document).parse();
  // textContent alone glues paragraphs together, so mark block ends first.
  const blocks = (article?.content ?? "").replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, "$&\n\n");
  const text = tidy(parseHTML(`<html><body>${blocks}</body></html>`).document.body.textContent ?? "");
  if (!text) throw new Error("No readable story text was found on that page.");
  // "Story - Site name" and "Story | Site name" keep only the story.
  // Wikisource titles are "Collection/Story".
  const title = ((article?.title ?? "").split(/\s+[|\u2013\u2014-]\s+/)[0].split("/").pop() ?? "").trim();
  return { title: title || url.hostname, text };
}

/** Split on paragraph breaks into pieces of roughly `size` characters. */
export function chunk(text: string, size: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const para of text.split(/\n\n+/)) {
    if (current && current.length + para.length > size) {
      out.push(current);
      current = "";
    }
    if (para.length > size * 1.5) {
      for (let i = 0; i < para.length; i += size) out.push(para.slice(i, i + size));
      continue;
    }
    current += (current ? "\n\n" : "") + para;
  }
  if (current) out.push(current);
  return out;
}
