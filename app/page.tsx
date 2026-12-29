"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DEFAULT_MODEL,
  EMPTY,
  PROVIDER_NAME,
  detectProvider,
  loadConnection,
  saveConnection,
  writeRequest,
  type Connection,
} from "@/lib/connection";
import { thumbSrc } from "@/lib/panel";
import { STYLES, type StorySummary, type StyleId } from "@/lib/types";

const STARTERS = [
  { label: "The Legend of Sleepy Hollow", url: "https://gutenberg.pglaf.org/4/41/41-0.txt" },
  { label: "The Yellow Wallpaper", url: "https://gutenberg.pglaf.org/1/9/5/1952/1952-0.txt" },
  { label: "The Metamorphosis", url: "https://gutenberg.pglaf.org/5/2/0/5200/5200-0.txt" },
];

/** Put forward in the hero: the two filmed pieces. */
const FEATURES = [
  {
    href: "/film",
    img: "/films/napoleon/posters/n-a3-austerlitz.jpg",
    label: "The film",
    title: "Napoleon",
    line: "54 clips, 8 decisions, 8 endings. Toulon to Saint Helena, or somewhere else.",
    go: "Watch it",
  },
  {
    href: "/ad",
    img: "/ads/ten-minutes/posters/opening.jpg",
    label: "The ad",
    title: "Ten Minutes",
    line: "Her boyfriend is on his way, and you dress her.",
    go: "Play it",
  },
];

interface Config {
  canCreate: boolean;
  needsCode: boolean;
  needsModel: boolean;
}

export default function Home() {
  const router = useRouter();
  const [config, setConfig] = useState<Config | null>(null);
  const [mode, setMode] = useState<"url" | "text">("url");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [style, setStyle] = useState<StyleId>("manga");
  const [conn, setConn] = useState<Connection>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stories, setStories] = useState<StorySummary[] | null>(null);

  useEffect(() => {
    fetch("/api/stories")
      .then((r) => r.json())
      .then(setStories)
      .catch(() => setStories([]));
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: Config) => {
        setConfig(c);
        setConn(loadConnection());
      })
      .catch(() => setConfig({ canCreate: false, needsCode: false, needsModel: false }));
  }, []);

  const edit = (patch: Partial<Connection>) => setConn((c) => ({ ...c, ...patch }));
  // The key says whether it is Claude's or OpenAI's. Any other key needs its endpoint named.
  const [custom, setCustom] = useState(false);
  const detected = detectProvider(conn.apiKey);
  const unknownKey = !!conn.apiKey.trim() && !detected;
  const otherEndpoint = custom || !!conn.baseUrl || unknownKey;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    saveConnection(conn);
    try {
      const res = await fetch(
        "/api/stories",
        writeRequest(conn, mode === "url" ? { url, style } : { text, title, style }),
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start that story.");
      router.push(`/story/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <>
      <header className="nav">
        <div className="wrap">
          <div className="bar">
            <Link href="/" className="logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
              inkfork
            </Link>
            <nav className="links" aria-label="Primary">
              <a href="#stories">Your stories</a>
              <Link href="/film">The film</Link>
              <Link href="/ad">The ad</Link>
              <Link href="/skill">The skill</Link>
              <a href="https://www.interactstudio.space/">interactstudio</a>
            </nav>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="wrap in">
            <div>
              <span className="chip">
                <span className="dot" />
                Narrative branching · An interactstudio experiment
              </span>
              <h1>
                Read the story. Then <em>break it</em>.
              </h1>
              <p className="sub">
                Inkfork reads the plot of a story, then deals it back a scene at a time as illustrated panels.
                At each one you pick what the protagonist does: follow the original, or take a turn the author
                never wrote.
              </p>
              {config?.canCreate && (
                <p className="fine">
                  Give it a link or paste text. Works on pages with the story as text. Use stories you have
                  the right to adapt; public-domain texts are safe.
                </p>
              )}
              <div className="features">
                {FEATURES.map((f) => (
                  <Link key={f.href} href={f.href} className="feature">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.img} alt="" />
                    <span className="feature-words">
                      <span className="label">{f.label}</span>
                      <strong>{f.title}</strong>
                      <span className="feature-line">{f.line}</span>
                      <span className="btn">
                        {f.go} <span className="ar">→</span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {config === null ? (
              <div />
            ) : !config.canCreate ? (
              <div className="form">
                <span className="label">Reading room</span>
                <p className="note">
                  This copy holds finished stories. Every branch is already written and drawn, so nothing
                  here needs a model running.
                </p>
                <div>
                  <a className="btn" href="#stories">
                    Pick a story <span className="ar">→</span>
                  </a>
                </div>
              </div>
            ) : (
              <form className="form" onSubmit={submit}>
                <div className="tabs" role="group" aria-label="Story source">
                  <button type="button" aria-pressed={mode === "url"} onClick={() => setMode("url")}>
                    From a link
                  </button>
                  <button type="button" aria-pressed={mode === "text"} onClick={() => setMode("text")}>
                    Paste text
                  </button>
                </div>

                {mode === "url" ? (
                  <>
                    <label className="field">
                      <span className="label">Story page or .txt link</span>
                      <input
                        type="url"
                        required
                        placeholder="https://"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                      />
                    </label>
                    <div className="starters">
                      <span className="label">Try</span>
                      {STARTERS.map((s) => (
                        <button type="button" key={s.url} onClick={() => setUrl(s.url)}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label className="field">
                      <span className="label">Title</span>
                      <input value={title} onChange={(e) => setTitle(e.target.value)} />
                    </label>
                    <label className="field">
                      <span className="label">Story text</span>
                      <textarea required minLength={600} value={text} onChange={(e) => setText(e.target.value)} />
                    </label>
                  </>
                )}

                <label className="field">
                  <span className="label">Panel style</span>
                  <select value={style} onChange={(e) => setStyle(e.target.value as StyleId)}>
                    {Object.entries(STYLES).map(([id, s]) => (
                      <option key={id} value={id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                {(config.needsModel || conn.apiKey) && (
                  <fieldset className="connect">
                    <legend className="label">Story model</legend>
                    <div className="tabs" role="group" aria-label="Where the key is from">
                      <button
                        type="button"
                        aria-pressed={!otherEndpoint}
                        onClick={() => {
                          setCustom(false);
                          edit({ baseUrl: "" });
                        }}
                      >
                        Claude or OpenAI
                      </button>
                      <button type="button" aria-pressed={otherEndpoint} onClick={() => setCustom(true)}>
                        Other endpoint
                      </button>
                    </div>
                    {otherEndpoint && (
                      <label className="field">
                        <span className="label">OpenAI-compatible base URL</span>
                        <input
                          type="url"
                          required
                          placeholder="https://openrouter.ai/api/v1"
                          value={conn.baseUrl}
                          onChange={(e) => edit({ baseUrl: e.target.value })}
                        />
                      </label>
                    )}
                    <label className="field">
                      <span className="label">API key</span>
                      <input
                        type="password"
                        required={config.needsModel}
                        autoComplete="off"
                        value={conn.apiKey}
                        onChange={(e) => edit({ apiKey: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="label">Model{otherEndpoint ? "" : " (optional)"}</span>
                      <input
                        required={otherEndpoint}
                        placeholder={detected && !otherEndpoint ? DEFAULT_MODEL[detected] : ""}
                        value={conn.model}
                        onChange={(e) => edit({ model: e.target.value })}
                      />
                    </label>
                    <p className="hint" aria-live="polite">
                      {otherEndpoint
                        ? unknownKey && !custom && !conn.baseUrl
                          ? "This key is not from Claude or OpenAI, so name the endpoint it belongs to."
                          : "The key is sent to this endpoint as it is."
                        : detected
                          ? `${PROVIDER_NAME[detected]} key recognised. Scenes are written with ${conn.model.trim() || DEFAULT_MODEL[detected]}.`
                          : "Paste a Claude or OpenAI key. Inkfork reads which one it is from the key."}
                    </p>
                    <p className="hint">
                      The key stays in this browser and is sent with each scene request. The server does not
                      store it.
                    </p>
                  </fieldset>
                )}

                {config.needsCode && (
                  <label className="field">
                    <span className="label">Studio code</span>
                    <input
                      type="password"
                      required
                      autoComplete="off"
                      value={conn.code}
                      onChange={(e) => edit({ code: e.target.value })}
                    />
                  </label>
                )}

                {error && <p className="error">{error}</p>}
                <div>
                  <button className="btn" disabled={busy}>
                    {busy ? "Fetching the story" : "Fork this story"} <span className="ar">→</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="shelf wrap" id="stories">
          <div className="eyebrow">
            <span className="sq" style={{ background: "var(--cyan)" }} />
            <span className="label">Shelf</span>
          </div>
          <h2>Your stories</h2>
          {stories === null ? null : stories.length === 0 ? (
            <p className="empty">Nothing here yet. The first story you fork shows up on this shelf.</p>
          ) : (
            <div className="shelf-grid">
              {stories.map((s) => (
                <Link key={s.id} href={`/story/${s.id}`} className="card">
                  <div className="card-art">
                    {(s.cover || s.rootId) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.cover ?? thumbSrc(s, s.rootId!)} alt="" loading="lazy" />
                    )}
                  </div>
                  <div className="card-body">
                    <h3>{s.title}</h3>
                    <p>
                      {s.status === "ready"
                        ? s.format === "inquiry"
                          ? "A case to work out"
                          : `${s.nodeCount} scene${s.nodeCount === 1 ? "" : "s"}`
                        : s.status === "working"
                          ? s.progress || "Being read"
                          : "Stopped with an error"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
