"use client";

import { useRef, useState } from "react";
import { pageKey, pagesOf, panelSrc } from "@/lib/panel";
import { typeset } from "@/lib/typeset";
import type { Choice, Story, StoryNode } from "@/lib/types";

/**
 * A story told as a documentary: one wide picture a frame, its narration set
 * as a caption along the bottom, and the decision laid out under the last
 * caption of a scene.
 */
export default function Film({
  story,
  node,
  page,
  chapter,
  closed,
  only,
  pending,
  error,
  canBack,
  canForward,
  tabs,
  firstTab,
  lastFork,
  onBack,
  onForward,
  onPick,
  onGo,
  onOpen,
}: {
  story: Story;
  node: StoryNode;
  page: number;
  /** The scene's number on this road, as a roman numeral. */
  chapter: string;
  /** Not begun yet: show the title card. */
  closed: boolean;
  only: Choice | null;
  pending: string | null;
  error: string;
  canBack: boolean;
  canForward: boolean;
  /** The decisions made on the way here, and the number of the first one shown. */
  tabs: { node: StoryNode; label: string }[];
  firstTab: number;
  lastFork: string | null;
  onBack: () => void;
  onForward: () => void;
  onPick: (node: StoryNode, choice: Choice) => void;
  onGo: (nodeId: string, page: number, dir: "fwd" | "back") => void;
  onOpen: () => void;
}) {
  const pages = pagesOf(node);
  const current = pages[page];
  const last = page === pages.length - 1;
  const swipe = useRef<number | null>(null);
  const src = panelSrc(story, pageKey(node, page));

  return (
    <div className="film">
      <div
        className={closed ? "film-frame untold" : "film-frame"}
        onPointerDown={(e) => (swipe.current = e.pointerType === "mouse" ? null : e.clientX)}
        onPointerUp={(e) => {
          const from = swipe.current;
          swipe.current = null;
          if (from === null || Math.abs(e.clientX - from) < 50) return;
          if (e.clientX < from) onForward();
          else onBack();
        }}
      >
        <div className="film-pic">
          <Plates src={src} alt={current.imagePrompt} />
          {!closed && (
            <>
              <button className="film-zone back" onClick={onBack} disabled={!canBack} aria-label="Previous frame">
                <Chevron />
              </button>
              <button className="film-zone fwd" onClick={onForward} disabled={!canForward} aria-label="Next frame">
                <Chevron />
              </button>
              <p className="film-mark">
                <span>{chapter}</span>
                {typeset(node.title ?? story.title)}
              </p>
              {tabs.length > 0 && (
                <nav className="film-road" aria-label="Your choices so far">
                  {tabs.map((t, i) => (
                    <button
                      key={t.node.id}
                      onClick={() => onGo(t.node.id, pagesOf(t.node).length - 1, "back")}
                      aria-label={`Back to the choice: ${t.label}`}
                    >
                      {firstTab + i}
                      <span>{typeset(t.label)}</span>
                    </button>
                  ))}
                </nav>
              )}
            </>
          )}
        </div>

        {closed ? (
          <button className="film-title" onClick={onOpen} aria-label={`Begin ${story.title}`}>
            <span className="film-title-name">{typeset(story.title)}</span>
            <span className="film-title-go">Begin</span>
          </button>
        ) : (
          <div className="film-words" key={`${node.id}:${page}`}>
            <p className={`film-caption${current.text.length > 480 ? " longer" : current.text.length > 300 ? " long" : ""}`}>
              {typeset(current.text.replace(/\s*\n+\s*/g, " "))}
            </p>
            {error && <p className="film-error">{error}</p>}
            {!last ? null : node.ending ? (
              <div className="film-end">
                <strong>The End</strong>
                <span>
                  {story.narration === "history"
                    ? node.beat !== null
                      ? "As it happened"
                      : "A course history did not take"
                    : node.beat !== null
                      ? "The original ending"
                      : "An ending the author never wrote"}
                </span>
                {lastFork && (
                  <button onClick={() => onGo(lastFork, pagesOf(story.nodes[lastFork]).length - 1, "back")}>
                    Back to the last untried fork
                  </button>
                )}
                <button onClick={() => onGo(story.rootId!, 0, "back")}>Start over</button>
              </div>
            ) : only ? null : (
              <>
                <p className="film-ask">The decision</p>
                <ol className="film-choices">
                  {node.choices.map((c, i) => (
                    <li key={c.id}>
                      <button className={pending === c.id ? "busy" : undefined} disabled={!!pending} onClick={() => onPick(node, c)}>
                        <span className="n">{i + 1}</span>
                        <span className="what">{pending === c.id ? "Writing what happens next\u2026" : typeset(c.label)}</span>
                        <Chevron />
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        )}

        {!closed && (
          <div className="film-ticks" aria-hidden>
            {pages.map((_, i) => (
              <i key={i} className={i <= page ? "on" : undefined} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The picture of the frame. The last one stays underneath until the next has
 * loaded, so frames dissolve into each other; each drifts slowly while it is up.
 */
function Plates({ src, alt }: { src: string; alt: string }) {
  const [top, setTop] = useState(src);
  const [under, setUnder] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [count, setCount] = useState(0);
  const [attempt, setAttempt] = useState(0);
  /** Pictures found to be taller than wide: plates drawn for a book page. */
  const [tall, setTall] = useState<Record<string, boolean>>({});
  if (src !== top) {
    if (state === "ready") setUnder(top);
    setTop(src);
    setState("loading");
    setCount(count + 1);
    setAttempt(0);
  }
  return (
    <div className="film-plates">
      {under && under !== top && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={under} src={under} alt="" className={`film-plate drift-${(count + 3) % 4}${tall[under] ? " tall" : ""}`} />
      )}
      {state === "ready" && tall[top] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`back:${top}`} src={top} alt="" className="film-back" />
      )}
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={top}
          src={attempt ? `${top}?retry=${attempt}` : top}
          alt={alt}
          className={`film-plate drift-${count % 4}${state === "ready" ? "" : " unseen"}${tall[top] ? " tall" : ""}`}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalHeight > img.naturalWidth) setTall((t) => ({ ...t, [top]: true }));
            setState("ready");
          }}
          onError={() => setState("failed")}
        />
      )}
      {state === "loading" && <p className="film-wait">Drawing the picture</p>}
      {state === "failed" && (
        <p className="film-wait">
          <button
            onClick={() => {
              setAttempt(attempt + 1);
              setState("loading");
            }}
          >
            The picture did not draw. Try again
          </button>
        </p>
      )}
    </div>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 3l7 7-7 7" />
    </svg>
  );
}
