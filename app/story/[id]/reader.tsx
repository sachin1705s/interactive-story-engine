"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadConnection, writeRequest } from "@/lib/connection";
import { pageKey, pagesOf, panelSrc } from "@/lib/panel";
import type { Choice, Story, StoryNode } from "@/lib/types";
import { roman, typeset } from "@/lib/typeset";
import Cover from "./cover";
import Film from "./film";
import Inquiry from "./inquiry";

type Place = { id: string; page: number };

export default function Reader({ id }: { id: string }) {
  const [story, setStory] = useState<Story | null>(null);
  const [missing, setMissing] = useState(false);
  const [at, setAt] = useState<Place | null>(null);
  /** Scenes read on the way here, first to current. Branches can merge, so this is the reader's own road. */
  const [saved, setTrail] = useState<string[]>([]);
  const road = useRef<string[]>([]);
  /** Bumped on every page turn so the turning leaf plays again. */
  const [turn, setTurn] = useState<{ n: number; dir: "fwd" | "back" } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** A book begun from its first page starts closed, showing its cover. */
  const [opened, setOpened] = useState(false);
  const swipe = useRef<number | null>(null);
  /** Opens the closed book with its animation; set by the cover while it is on the desk. */
  const openCover = useRef<(() => void) | null>(null);

  const load = useCallback(
    () =>
      fetch(`/api/stories/${id}`, { cache: "no-store" }).then(async (res) => {
        if (res.status === 404) return setMissing(true);
        const next = (await res.json()) as Story;
        setStory(next);
        // Resume where the reader left off.
        setAt((current) => {
          if (current || !next.rootId) return current;
          // A storyboard link names the scene; otherwise use the saved place ("<scene>.<page>").
          let saved = new URLSearchParams(window.location.search).get("at");
          try {
            saved ??= localStorage.getItem(`inkfork:at:${id}`);
          } catch {}
          const [nodeId, page] = (saved ?? "").split(".");
          const node = next.nodes[nodeId];
          if (!node) return { id: next.rootId, page: 0 };
          return { id: nodeId, page: Math.min(Number(page) || 0, pagesOf(node).length - 1) };
        });
      }),
    [id],
  );

  // Load once, then poll while the story is being read.
  const working = !story || story.status === "working";
  useEffect(() => {
    if (!working || missing) return;
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 2500);
    return () => clearInterval(t);
  }, [working, missing, load]);

  const go = useCallback(
    (nodeId: string, page = 0, dir: "fwd" | "back" = "fwd", from?: string) => {
      setAt({ id: nodeId, page });
      const t = road.current;
      const i = t.indexOf(nodeId);
      const next = i >= 0 ? t.slice(0, i + 1) : from && t[t.length - 1] === from ? [...t, nodeId] : [];
      setTrail(next);
      try {
        localStorage.setItem(`inkfork:trail:${id}`, JSON.stringify(next));
      } catch {}
      setTurn((t) => ({ n: (t?.n ?? 0) + 1, dir }));
      setError("");
      try {
        localStorage.setItem(`inkfork:at:${id}`, `${nodeId}.${page}`);
      } catch {}
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [id],
  );

  /** Scenes being written, by choice: a click and writing ahead share one request. */
  const writing = useRef(new Map<string, Promise<StoryNode>>());
  const write = useCallback(
    (nodeId: string, choiceId: string) => {
      const going = writing.current.get(choiceId);
      if (going) return going;
      const job = (async () => {
        const res = await fetch(`/api/stories/${id}/choose`, writeRequest(loadConnection(), { nodeId, choiceId }));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "That branch could not be written.");
        const child = data as StoryNode;
        setStory((s) => {
          if (!s) return s;
          const parent = s.nodes[nodeId];
          return {
            ...s,
            nodes: {
              ...s.nodes,
              [child.id]: child,
              [nodeId]: { ...parent, choices: parent.choices.map((c) => (c.id === choiceId ? { ...c, childId: child.id } : c)) },
            },
          };
        });
        return child;
      })();
      writing.current.set(choiceId, job);
      job.catch(() => {}).finally(() => writing.current.delete(choiceId));
      return job;
    },
    [id],
  );

  async function pick(node: StoryNode, choice: Choice) {
    if (pending) return;
    if (choice.childId && story?.nodes[choice.childId]) return go(choice.childId, 0, "fwd", node.id);
    setPending(choice.id);
    setError("");
    try {
      const child = await write(node.id, choice.id);
      go(child.id, 0, "fwd", node.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(null);
    }
  }

  async function retry() {
    await fetch(`/api/stories/${id}/retry`, writeRequest(loadConnection(), {}));
    load().catch(() => {});
  }

  const node = story?.status === "ready" && at ? (story.nodes[at.id] ?? null) : null;
  const pages = node ? pagesOf(node) : [];
  const page = Math.min(at?.page ?? 0, Math.max(pages.length - 1, 0));
  const last = page === pages.length - 1;
  // Until the reader has walked here in this sitting, use the saved road, or the first one written.
  const trail = useMemo(() => {
    if (!story || !node) return [];
    if (saved.includes(node.id)) return saved;
    let kept: unknown = null;
    try {
      kept = JSON.parse(localStorage.getItem(`inkfork:trail:${id}`) ?? "null");
    } catch {}
    return soundTrail(story, kept, node.id) ? kept : trailTo(story, node.id);
  }, [story, node, saved, id]);
  useEffect(() => {
    road.current = trail;
  }, [trail]);
  const here = node ? trail.indexOf(node.id) : -1;
  const parent = here > 0 ? story?.nodes[trail[here - 1]] : undefined;
  // A scene with one way on is a page turn, not a decision.
  const only = node && last && !node.ending && node.choices.length === 1 ? node.choices[0] : null;

  const closed = !!node && !opened && !parent && page === 0;
  const canBack = !!node && !pending && !closed && (page > 0 || !!parent);
  const canForward = !!node && !pending && (closed || !last || !!only);
  const back = () => {
    if (!node || !canBack) return;
    if (page > 0) go(node.id, page - 1, "back");
    else if (parent) go(parent.id, pagesOf(parent).length - 1, "back");
  };
  const forward = () => {
    if (!node || !canForward) return;
    if (closed) return openCover.current ? openCover.current() : setOpened(true);
    if (!last) go(node.id, page + 1);
    else if (only) pick(node, only);
  };

  // Arrow keys turn pages; number keys take a choice.
  const keys = useRef<{ back: () => void; forward: () => void; choose: (i: number) => void } | null>(null);
  useEffect(() => {
    keys.current = {
      back,
      forward,
      choose: (i) => {
        if (node && last && !closed && !node.ending && node.choices[i]) pick(node, node.choices[i]);
      },
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") keys.current?.forward();
      else if (e.key === "ArrowLeft") keys.current?.back();
      else if (/^[1-9]$/.test(e.key)) keys.current?.choose(Number(e.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Fetch the next picture while this page is being read.
  const ahead: string[] = [];
  if (story && node) {
    if (!last) ahead.push(panelSrc(story, pageKey(node, page + 1)));
    // The opening picture of every scene a choice here leads to, as soon as that scene exists.
    for (const c of node.choices) {
      const child = c.childId ? story.nodes[c.childId] : null;
      if (child) ahead.push(panelSrc(story, pageKey(child, 0)));
    }
  }
  const aheadKey = ahead.join("|");

  // Write ahead: on arriving at a scene, start writing every scene its choices lead to, so the
  // reader's pick is ready by the time they have read to the decision. Only with the machine's
  // own model: a visitor's key is not spent on scenes they may never read.
  const hereId = node?.id;
  const unwritten =
    story && node && !story.sealed && !story.published && !node.ending
      ? node.choices.filter((c) => !c.childId).map((c) => c.id).join("|")
      : "";
  useEffect(() => {
    if (!hereId || !unwritten || loadConnection().apiKey) return;
    for (const choiceId of unwritten.split("|")) write(hereId, choiceId).catch(() => {});
  }, [hereId, unwritten, write]);
  useEffect(() => {
    for (const src of aheadKey ? aheadKey.split("|") : []) new Image().src = src;
  }, [aheadKey]);

  if (missing) {
    return (
      <Shell>
        <div className="status">
          <h2>No such story</h2>
          <p>It may have been deleted.</p>
          <Link href="/" className="link-btn">
            Back to the shelf
          </Link>
        </div>
      </Shell>
    );
  }
  if (!story) return <Shell />;

  if (story.status === "working") {
    return (
      <Shell title={story.title}>
        <div className="status" aria-live="polite">
          <h2>Reading the story</h2>
          <p>{story.progress || "Starting"}</p>
          <p className="label">
            A long story takes a minute or two to read.
          </p>
        </div>
      </Shell>
    );
  }
  if (story.status === "error") {
    return (
      <Shell title={story.title}>
        <div className="status">
          <h2>The read stopped</h2>
          <p>{story.error}</p>
          <button className="btn" onClick={retry}>
            Try again
          </button>
        </div>
      </Shell>
    );
  }

  if (story.format === "inquiry" && story.inquiry) {
    return (
      <Shell
        stage
        title={story.title}
        right={
          <nav className="links" aria-label="Story">
            <Link href={`/story/${id}/tree`}>Every scene</Link>
          </nav>
        }
      >
        <Inquiry story={story} />
      </Shell>
    );
  }

  if (!node) return <Shell title={story.title} />;

  const read = trail.slice(0, here + 1).map((nid) => story.nodes[nid]).filter(Boolean);
  const lastFork = [...read].reverse().find((n) => n.id !== node.id && n.choices.some((c) => !c.childId))?.id ?? null;
  // The choice the reader made to get here; a shared scene has several ways in.
  const via = parent?.choices.find((c) => c.childId === node.id)?.label ?? (parent ? node.via : null);
  const current = pages[page];
  // Pages already turned on this path, for the folio numbers.
  let before = 0;
  for (const n of read) if (n.id !== node.id) before += pagesOf(n).length;
  const folio = (before + page) * 2 + 2;
  // The decision always sits on the right-hand page; before it the picture changes sides.
  const pictureLeft = last || page % 2 === 0;
  const paragraphs = typeset(current.text).split(/\n{2,}/).filter(Boolean);
  // A scene opens like a chapter: its first words are set in small capitals.
  const lead = page === 0 ? (paragraphs[0]?.match(/^(\S+\s+\S+\s+\S+)(\s[\s\S]*)$/) ?? null) : null;
  // One index tab per decision made on the way here; a tab turns back to it.
  const forks: { node: StoryNode; label: string }[] = [];
  for (let i = 1; i < read.length; i++) {
    const from = read[i - 1];
    const label = from.choices.find((c) => c.childId === read[i].id)?.label;
    if (from.choices.length > 1 && label) forks.push({ node: from, label });
  }
  const tabs = forks.slice(-9);

  const links = (
    <nav className="links" aria-label="Story">
      <Link href={`/story/${id}/tree`}>Map of the story</Link>
      <a href={`/api/stories/${id}/ncp`} title="The story and its branches as a Narrative Context Protocol file">
        Download story file
      </a>
    </nav>
  );

  if (story.format === "documentary") {
    return (
      <Shell stage title={story.title} right={links}>
        <Film
          story={story}
          node={node}
          page={page}
          chapter={roman(Math.max(read.length, 1))}
          closed={closed}
          only={only}
          pending={pending}
          error={error}
          canBack={canBack}
          canForward={canForward}
          tabs={tabs}
          firstTab={forks.length - tabs.length + 1}
          lastFork={lastFork}
          onBack={back}
          onForward={forward}
          onPick={pick}
          onGo={go}
          onOpen={() => setOpened(true)}
        />
      </Shell>
    );
  }

  const picture = (
    <section className={`page picture ${last ? "wide" : "tall"} ${pictureLeft ? "lhs" : "rhs"}`} key={`pic:${node.id}:${page}`}>
      <figure>
        <Art src={panelSrc(story, pageKey(node, page))} alt={current.imagePrompt} />
        {last && node.title && <figcaption>{typeset(node.title)}</figcaption>}
      </figure>
      <span className="folio">{pictureLeft ? folio : folio + 1}</span>
    </section>
  );

  const words = (
    <section className={`page words ${pictureLeft ? "rhs" : "lhs"}`} key={`txt:${node.id}:${page}`}>
      <header className="running">{typeset(pictureLeft ? (node.title ?? story.title) : story.title)}</header>
      <div className={page === 0 ? "prose opens" : "prose"}>
        {page === 0 && (
          <div className="chapter">
            <span className="numeral">{roman(Math.max(read.length, 1))}</span>
            <p className="chose">{typeset(via ?? node.title ?? story.title)}</p>
          </div>
        )}
        <div className={`body${current.text.length < 300 ? " brief" : ""}${last && !node.ending ? " asks" : ""}`}>
          {paragraphs.map((p, i) =>
            i === 0 && lead ? (
              <p key={i}>
                <span className="lead">{lead[1]}</span>
                {lead[2]}
              </p>
            ) : (
              <p key={i}>{p}</p>
            ),
          )}
        </div>

        {error && <p className="error">{error}</p>}

        {!last ? null : node.ending ? (
          <div className="end">
            <strong>The end</strong>
            <span>{node.beat !== null ? "The original ending" : "An ending the author never wrote"}</span>
            <div className="end-links">
              {lastFork && (
                <button className="link-btn" onClick={() => go(lastFork, pagesOf(story.nodes[lastFork]).length - 1, "back")}>
                  Back to the last untried fork
                </button>
              )}
              <button className="link-btn" onClick={() => go(story.rootId!, 0, "back")}>
                Start over
              </button>
            </div>
          </div>
        ) : (
          <ul className={only ? "choices single" : "choices"}>
            {node.choices.map((c, i) => (
              <li key={c.id}>
                <button
                  className={`choice${pending === c.id ? " busy" : ""}`}
                  disabled={!!pending}
                  onClick={() => pick(node, c)}
                >
                  <span className="n">{only ? <Arrow /> : i + 1}</span>
                  <span>{pending === c.id ? "Writing what happens next\u2026" : typeset(c.label)}</span>
                  {!only && c.childId && pending !== c.id && <span className="seen">read</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <span className="folio">{pictureLeft ? folio + 1 : folio}</span>
    </section>
  );

  return (
    <Shell
      stage
      title={story.title}
      right={links}
    >
      <div className="desk">
        <DeskThings />
        <button className="turn prev" onClick={back} disabled={!canBack} aria-label="Previous page">
          <span className="knob">
            <Arrow />
          </span>
        </button>
        {closed ? (
          <Cover title={typeset(story.title)} onOpen={() => setOpened(true)} opener={openCover} />
        ) : (
          <div
            className="book"
            onPointerDown={(e) => (swipe.current = e.pointerType === "mouse" ? null : e.clientX)}
            onPointerUp={(e) => {
              const from = swipe.current;
              swipe.current = null;
              if (from === null || Math.abs(e.clientX - from) < 50) return;
              if (e.clientX < from) forward();
              else back();
            }}
          >
            <div className="spread">
              {pictureLeft ? picture : words}
              {pictureLeft ? words : picture}
              {canBack && <button className="curl back" onClick={back} aria-label="Turn back a page" />}
              {canForward && <button className="curl" onClick={forward} aria-label="Turn the page" />}
              {turn && <div key={turn.n} className={`leaf ${turn.dir}`} aria-hidden />}
            </div>
            {tabs.length > 0 && (
              <nav className="tabs-index" aria-label="Your choices so far">
                {tabs.map((t, i) => (
                  <button
                    key={t.node.id}
                    onClick={() => go(t.node.id, pagesOf(t.node).length - 1, "back")}
                    aria-label={`Back to the choice: ${t.label}`}
                  >
                    {forks.length - tabs.length + i + 1}
                    <span>{typeset(t.label)}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        )}
        <button className="turn next" onClick={forward} disabled={!canForward} aria-label="Next page">
          <span className="knob">
            <Arrow />
          </span>
        </button>
      </div>
    </Shell>
  );
}

/** A pen left lying on the desk beside the book. */
function DeskThings() {
  return (
    <div className="desk-things" aria-hidden>
      <svg className="thing pen" viewBox="0 0 360 60">
        <rect x="14" y="26" width="300" height="20" rx="10" fill="rgba(0,0,0,.35)" />
        <rect x="8" y="18" width="210" height="22" rx="11" fill="#1c2a44" />
        <rect x="8" y="20" width="210" height="5" rx="2.5" fill="rgba(255,255,255,.22)" />
        <rect x="214" y="17" width="14" height="24" rx="2" fill="#d2ad5c" />
        <rect x="60" y="17" width="6" height="24" fill="#d2ad5c" />
        <path d="M228 19h46l10 10-10 10h-46z" fill="#24365a" />
        <path d="M282 21l60 8-60 8z" fill="#d9b563" />
        <path d="M296 29h40" stroke="#6d5320" strokeWidth="1.5" />
        <path d="M70 15h120a4 4 0 0 1 0 6H70z" fill="#d2ad5c" />
      </svg>
    </div>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 10h12M11 5l5 5-5 5" />
    </svg>
  );
}

function Shell({
  title,
  right,
  stage,
  children,
}: {
  title?: string;
  right?: React.ReactNode;
  /** The book takes the whole window instead of the site's column. */
  stage?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={stage ? "stage" : "wrap"}>
      <header className="nav bar">
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
          inkfork
        </Link>
        <h1>{title}</h1>
        {right}
      </header>
      <main>{children}</main>
    </div>
  );
}

function Art({ src, alt }: { src: string; alt: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="panel-art">
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={attempt ? `${src}?retry=${attempt}` : src}
          alt={alt}
          style={{ opacity: state === "ready" ? 1 : 0 }}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      )}
      {state === "loading" && (
        <div className="wait">
          <span>Drawing the picture</span>
        </div>
      )}
      {state === "failed" && (
        <div className="wait">
          <button
            className="link-btn"
            onClick={() => {
              setAttempt((a) => a + 1);
              setState("loading");
            }}
          >
            The picture did not draw. Try again
          </button>
        </div>
      )}
    </div>
  );
}

/** The road to a scene by first parents; a merged scene has others, but this one is always valid. */
function trailTo(story: Story, nodeId: string) {
  const road: string[] = [];
  for (let n: StoryNode | undefined = story.nodes[nodeId]; n; n = n.parentId ? story.nodes[n.parentId] : undefined) {
    road.unshift(n.id);
  }
  return road;
}

/** A saved road is usable if it runs from the opening to the scene, each step by a real choice. */
function soundTrail(story: Story, road: unknown, nodeId: string): road is string[] {
  if (!Array.isArray(road) || road[0] !== story.rootId || road[road.length - 1] !== nodeId) return false;
  return road.every((nid, i) => i === 0 || !!story.nodes[road[i - 1]]?.choices.some((c) => c.childId === nid));
}
