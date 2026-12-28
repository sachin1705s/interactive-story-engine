"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { panelSrc, thumbSrc } from "@/lib/panel";
import { filmCut } from "@/lib/inquiry-cut.mjs";
import type { Story, StoryNode } from "@/lib/types";
import Sketch from "../sketch";

const W = 220;
const H = 199; // 147 image + 52 title
const COL = 310;
const ROW = H + 26;
const MIN = 0.05;
const MAX = 2;

interface Placed {
  node: StoryNode;
  x: number;
  y: number;
  parent?: Placed;
}

interface View {
  x: number;
  y: number;
  k: number;
}

/**
 * An inquiry has no scenes of the usual kind, so the board shows its film cut:
 * the story as plain scenes joined by cuts and choices. A scene whose words
 * already stand on the board is a repeat (`beat: null`); `copies` says how
 * many scenes carry the same words.
 */
function asBoard(story: Story): { story: Story; copies: Record<string, number>; different: number; doors: Record<string, string> } {
  const { scenes } = filmCut(story.inquiry!);
  const wordsOf = (s: { title: string; summary: string }) => `${s.title}|${s.summary}`;
  const count = new Map<string, number>();
  for (const s of scenes) count.set(wordsOf(s), (count.get(wordsOf(s)) ?? 0) + 1);
  const out = (s: (typeof scenes)[number]) => (s.next ? [{ label: "", to: s.next }] : (s.choices ?? []));
  // Column: the longest way here from the opening. The cut has no loops.
  const depth: Record<string, number> = { [scenes[0].id]: 0 };
  const via: Record<string, string> = {};
  const byId = new Map(scenes.map((s) => [s.id, s]));
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const o of out(byId.get(id)!)) visit(o.to);
    order.unshift(id);
  };
  visit(scenes[0].id);
  for (const id of order) {
    for (const o of out(byId.get(id)!)) {
      depth[o.to] = Math.max(depth[o.to] ?? 0, (depth[id] ?? 0) + 1);
      if (o.label) via[o.to] ??= o.label;
    }
  }
  const told = new Set<string>();
  const copies: Record<string, number> = {};
  const nodes: Record<string, StoryNode> = {};
  for (const s of scenes) {
    const first = !told.has(wordsOf(s));
    told.add(wordsOf(s));
    copies[s.id] = count.get(wordsOf(s))!;
    nodes[s.id] = {
      id: s.id,
      parentId: null,
      via: via[s.id] ?? null,
      depth: depth[s.id] ?? 0,
      beat: first ? 0 : null,
      nextBeat: null,
      drift: 0,
      title: s.title,
      text: s.summary,
      summary: s.summary,
      imagePrompt: s.art,
      choices: out(s).map((o, i) => ({ id: `${s.id}:${i}`, label: o.label || "Runs straight on", kind: "canon", childId: o.to })),
      ending: !s.next && !s.choices?.length,
      createdAt: story.createdAt,
    };
  }
  // Where each card opens the story: its scene, its page, and what the reader holds by then.
  const doors: Record<string, string> = {};
  for (const s of scenes) {
    const ask = new URLSearchParams({ at: s.where });
    if (s.frame > 0) ask.set("page", String(s.frame + 1));
    if (s.has.length) ask.set("has", s.has.join(","));
    doors[s.id] = `/story/${story.id}?${ask}`;
  }
  return { story: { ...story, weave: true, rootId: scenes[0].id, nodes }, copies, different: count.size, doors };
}

/** Edit a scene's title, the words of each page and its choice labels. The shape of the story is not changed here. */
function SceneEditor({
  storyId,
  node,
  onSaved,
  onClose,
}: {
  storyId: string;
  node: StoryNode;
  onSaved: (node: StoryNode) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(node.title ?? "");
  const [pages, setPages] = useState(() => (node.pages?.length ? node.pages.map((p) => p.text) : [node.text]));
  const [labels, setLabels] = useState(() => node.choices.map((c) => c.label));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/stories/${storyId}/scene/${node.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, pages, choices: node.choices.map((c, i) => ({ id: c.id, label: labels[i] })) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The scene could not be saved.");
      onSaved(body as StoryNode);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <form
      className="scene-edit"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label>
        <span className="label">Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
      </label>
      {pages.map((text, i) => (
        <label key={i}>
          <span className="label">{pages.length > 1 ? `Page ${i + 1} of ${pages.length}` : "Text"}</span>
          <textarea
            value={text}
            rows={Math.max(3, Math.ceil(text.length / 44))}
            onChange={(e) => setPages((all) => all.map((t, j) => (j === i ? e.target.value : t)))}
          />
        </label>
      ))}
      {node.choices.map((c, i) => (
        <label key={c.id}>
          <span className="label">Choice {i + 1}</span>
          <input
            value={labels[i]}
            maxLength={120}
            onChange={(e) => setLabels((all) => all.map((t, j) => (j === i ? e.target.value : t)))}
          />
        </label>
      ))}
      {error && <p className="scene-edit-error">{error}</p>}
      <div className="scene-edit-row">
        <button type="submit" className="link-btn" disabled={busy}>
          {busy ? "Saving" : "Save"}
        </button>
        <button type="button" className="link-btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const nameOf = (n: StoryNode) => n.title || n.via || n.summary.split(" ").slice(0, 4).join(" ");

export default function Storyboard({ id }: { id: string }) {
  const [loaded, setStory] = useState<Story | null>(null);
  const board = useMemo(() => (loaded?.format === "inquiry" && loaded.inquiry ? asBoard(loaded) : null), [loaded]);
  const story = board?.story ?? loaded;
  const inquiry = !!board;
  /** The real picture for a card of an inquiry, where one has been painted. */
  const painted = (art: string) => loaded?.inquiry?.pictures?.[art]?.src;
  /** The same picture at card size, where the story keeps a `thumbs` folder beside its pictures: the canvas shows every scene at once. */
  const small = (art: string) => painted(art)?.replace(/\/(frames|painted)\/[^/]+$/, `/thumbs/${art}.webp`);
  const [view, setView] = useState<View>({ x: 40, y: 0, k: 0.45 });
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  // A published story keeps its drawn panels as files; editing it would make it a working copy that draws again.
  const canEdit = !!loaded && !inquiry && !loaded.published;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; moved: boolean } | null>(null);
  const placedOnce = useRef(false);

  useEffect(() => {
    fetch(`/api/stories/${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((next: Story | null) => {
        setStory(next);
        // ?sel=<scene id> opens the canvas with that scene's panel showing.
        const sel = new URLSearchParams(window.location.search).get("sel");
        if (sel && (next?.nodes[sel] || next?.inquiry)) setSelected(sel);
      })
      .catch(() => {});
  }, [id]);

  // Left to right: depth is the column. A tree gives each ending its own row;
  // a woven story is layered, each scene near the scenes that lead into it.
  const { placed, byId, edges, width, height } = useMemo(() => {
    const placed: Placed[] = [];
    const byId = new Map<string, Placed>();
    const edges: { from: Placed; to: Placed }[] = [];
    const root = story?.rootId ? story.nodes[story.rootId] : undefined;
    if (story && root && story.weave) {
      const cols = new Map<number, Placed[]>();
      const strands = story.bible?.strands?.map((s) => s.id) ?? [];
      for (const node of Object.values(story.nodes)) {
        const p: Placed = { node, x: node.depth * COL, y: 0 };
        placed.push(p);
        byId.set(node.id, p);
        cols.set(node.depth, [...(cols.get(node.depth) ?? []), p]);
      }
      for (const p of placed) {
        for (const c of p.node.choices) {
          const to = c.childId ? byId.get(c.childId) : undefined;
          // Two choices that lead to the same scene are drawn as one line.
          if (!to || edges.some((e) => e.from === p && e.to === to)) continue;
          edges.push({ from: p, to });
          to.parent ??= p;
        }
      }
      // Shared scenes keep to their strand's lane; turns and endings sit by the scene they left.
      const LANE = ROW * 5;
      const lane = (p: Placed) => Math.max(0, strands.indexOf(p.node.strand ?? "")) * LANE;
      for (const depth of [...cols.keys()].sort((a, b) => a - b)) {
        const col = cols.get(depth)!;
        const want = new Map(
          col.map((p) => {
            if (p.node.role === "shared") return [p, lane(p)] as const;
            const into = edges.filter((e) => e.to === p).map((e) => e.from.y);
            // The film cut of an inquiry has no strands: a scene sits level with the scenes that lead into it.
            const step = story.format === "inquiry" ? 0 : ROW;
            return [p, into.length ? into.reduce((a, b) => a + b, 0) / into.length + step : lane(p) + step] as const;
          }),
        );
        col.sort((a, b) => want.get(a)! - want.get(b)!);
        let floor = -Infinity;
        for (const p of col) {
          p.y = Math.max(want.get(p)!, floor);
          floor = p.y + ROW;
        }
      }
    } else if (root) {
      let row = 0;
      const place = (node: StoryNode, parent?: Placed): Placed => {
        const p: Placed = { node, x: node.depth * COL, y: 0, parent };
        placed.push(p);
        byId.set(node.id, p);
        const kids = node.choices
          .map((c) => (c.childId ? story?.nodes[c.childId] : undefined))
          .filter((n): n is StoryNode => !!n)
          .map((n) => place(n, p));
        for (const kid of kids) edges.push({ from: p, to: kid });
        p.y = kids.length ? (kids[0].y + kids[kids.length - 1].y) / 2 : row++ * ROW;
        return p;
      };
      place(root);
      // The opening leads the list either way.
    }
    if (root) placed.sort((a, b) => Number(b.node.id === root.id) - Number(a.node.id === root.id));
    return {
      placed,
      byId,
      edges,
      width: Math.max(0, ...placed.map((p) => p.x)) + W,
      height: Math.max(0, ...placed.map((p) => p.y)) + H,
    };
  }, [story]);

  const centreOn = useCallback((p: Placed, k: number, leftBias = 0.5) => {
    const el = box.current;
    if (!el) return;
    setView({
      k,
      x: el.clientWidth * leftBias - (p.x + W / 2) * k,
      y: el.clientHeight / 2 - (p.y + H / 2) * k,
    });
  }, []);

  const fit = useCallback(() => {
    const el = box.current;
    if (!el || !width) return;
    const k = Math.max(MIN, Math.min(1, (el.clientWidth - 60) / width, (el.clientHeight - 150) / height));
    // Clear of the legend above and the zoom buttons below.
    setView({ k, x: (el.clientWidth - width * k) / 2, y: (el.clientHeight - height * k) / 2 + 12 });
  }, [width, height]);

  // Open on the first scene (or the linked one), large enough to see the panels.
  useEffect(() => {
    const root = placed[0];
    if (!root || placedOnce.current) return;
    const frame = requestAnimationFrame(() => {
      placedOnce.current = true;
      const sel = new URLSearchParams(window.location.search).get("sel");
      const at = sel ? byId.get(sel) : undefined;
      if (at) centreOn(at, 0.6, 0.3);
      else centreOn(root, 0.6, 0.18);
    });
    return () => cancelAnimationFrame(frame);
  }, [placed, byId, centreOn]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = box.current;
    if (!el) return;
    const px = cx ?? el.clientWidth / 2;
    const py = cy ?? el.clientHeight / 2;
    setView((v) => {
      const k = Math.min(MAX, Math.max(MIN, v.k * factor));
      const r = k / v.k;
      return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
    });
  }, []);

  // Wheel and trackpad pinch zoom toward the pointer. Needs a non-passive listener.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest(".drawer")) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".drawer, .canvas-tools")) return;
    drag.current = { px: e.clientX, py: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    d.px = e.clientX;
    d.py = e.clientY;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const onPointerUp = () => {
    // Let the click that follows a drag be ignored, then clear.
    setTimeout(() => (drag.current = null), 0);
    setDragging(false);
  };

  const pick = (nodeId: string) => {
    if (drag.current?.moved) return;
    setSelected(nodeId);
  };

  // Scenes on the way from the opening to the selected one.
  const lit = useMemo(() => {
    const ids = new Set<string>();
    for (let p = selected ? byId.get(selected) : undefined; p; p = p.parent) ids.add(p.node.id);
    return ids;
  }, [selected, byId]);

  const sel = selected ? story?.nodes[selected] : undefined;
  const endings = placed.filter((p) => p.node.ending).length;

  return (
    <div className="canvas-page">
      <div className="wrap wide" style={{ width: "100%" }}>
        <header className="nav bar">
          <Link href="/" className="logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
            inkfork
          </Link>
          <h1>
            {!story
              ? ""
              : board
                ? `${story.title} · ${placed.length} scenes · ${board.different} different · ${placed.length - board.different} repeats · ${endings} endings`
                : `${story.title} · ${placed.length} scenes · ${endings} endings`}
          </h1>
          <nav className="links" aria-label="Story">
            {process.env.NEXT_PUBLIC_BRIEF && <a href={process.env.NEXT_PUBLIC_BRIEF}>Back to the picture brief</a>}
            {loaded && (
              <a href={`/api/stories/${id}`} download={`${id}.inkfork.json`} title="The whole story as an Inkfork file">
                Download story
              </a>
            )}
            {loaded && !inquiry && (
              <a href={`/api/stories/${id}/ncp`} title="The story and its branches as a Narrative Context Protocol file">
                Download script
              </a>
            )}
            <Link href={`/story/${id}`}>Back to reading</Link>
          </nav>
        </header>
      </div>

      <div
        ref={box}
        className={`canvas${dragging ? " dragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="layer" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg width={width} height={height} aria-hidden>
            {edges.map(({ from, to }) => (
              <path
                key={`${from.node.id}>${to.node.id}`}
                className={`edge${to.node.beat === null ? " off" : ""}${
                  lit.has(to.node.id) && lit.has(from.node.id) ? " lit" : ""
                }`}
                d={`M${from.x + W},${from.y + H / 2} C${from.x + W + 45},${from.y + H / 2} ${to.x - 45},${to.y + H / 2} ${to.x},${to.y + H / 2}`}
              />
            ))}
          </svg>
          {story &&
            placed.map((p) => (
              <button
                key={p.node.id}
                className={`cnode${p.node.beat === null ? " off" : ""}${p.node.ending ? " fin" : ""}${
                  lit.has(p.node.id) ? " lit" : ""
                }${selected === p.node.id ? " sel" : ""}`}
                style={{ left: p.x, top: p.y }}
                onClick={() => pick(p.node.id)}
                onDoubleClick={() => {
                  if (!drag.current?.moved) window.location.assign(board ? board.doors[p.node.id] : `/story/${story.id}?at=${p.node.id}`);
                }}
              >
                {board ? (
                  <span className="cpic">
                    {painted(p.node.imagePrompt) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="cpainted"
                        src={small(p.node.imagePrompt)}
                        alt=""
                        decoding="async"
                        draggable={false}
                        onError={(e) => {
                          const full = painted(p.node.imagePrompt);
                          if (full && !e.currentTarget.src.endsWith(full)) e.currentTarget.src = full;
                        }}
                      />
                    ) : (
                      <Sketch art={p.node.imagePrompt} />
                    )}
                    <span>{p.node.text}</span>
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbSrc(story, p.node.id)} alt="" loading="lazy" decoding="async" draggable={false} />
                )}
                <span className="ct">
                  <i />
                  {nameOf(p.node)}
                  {board && board.copies[p.node.id] > 1 && <em>×{board.copies[p.node.id]}</em>}
                </span>
              </button>
            ))}
        </div>

        <div className="canvas-key">
          <span>
            <i />
            {inquiry ? "Words told here first" : "Original story"}
          </span>
          <span>
            <i className="off" />
            {inquiry ? "The same words again" : "New branch"}
          </span>
          <span>
            <i className="fin" />
            Ending
          </span>
          <span>Drag to move · scroll to zoom · click a scene to see it · double-click to read from there</span>
        </div>

        <div className="canvas-tools">
          <button onClick={() => zoomAt(1 / 1.35)} aria-label="Zoom out">
            −
          </button>
          <button onClick={() => zoomAt(1.35)} aria-label="Zoom in">
            +
          </button>
          <button onClick={fit}>Fit</button>
          <button onClick={() => placed[0] && centreOn(placed[0], 0.6, 0.18)}>Start</button>
        </div>

        {story && sel && (
          <aside className="drawer" aria-label="Scene">
            <button className="close" onClick={() => setSelected(null)}>
              Close
            </button>
            {board ? (
              <span className="cpic wide" key={sel.id}>
                {painted(sel.imagePrompt) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="cpainted" src={painted(sel.imagePrompt)} alt="" />
                ) : (
                  <Sketch art={sel.imagePrompt} />
                )}
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={sel.id} src={panelSrc(story, sel.id)} alt={sel.imagePrompt} />
            )}
            <div className="drawer-body">
              <span className="label">
                {board
                  ? board.copies[sel.id] > 1
                    ? `${sel.id} · one of ${board.copies[sel.id]} scenes with these words`
                    : `${sel.id} · told once`
                  : sel.beat !== null
                    ? `Original story, beat ${sel.beat + 1}`
                    : "New branch"}
                {sel.ending ? " · ending" : ""}
              </span>
              {editing === sel.id ? (
                <SceneEditor
                  key={sel.id}
                  storyId={story.id}
                  node={sel}
                  onClose={() => setEditing(null)}
                  onSaved={(node) => {
                    setStory((s) => {
                      if (!s) return s;
                      const nodes = { ...s.nodes, [node.id]: node };
                      // The labels of this scene's choices are shown on the scenes they lead to.
                      for (const c of node.choices) {
                        const child = c.childId ? nodes[c.childId] : undefined;
                        if (child && child.parentId === node.id) nodes[child.id] = { ...child, via: c.label };
                      }
                      return { ...s, nodes };
                    });
                    setEditing(null);
                  }}
                />
              ) : (
                <>
                  <h2>{nameOf(sel)}</h2>
                  {sel.via && <span className="via">{sel.via}</span>}
                  <p className="text">{sel.text}</p>
                  {canEdit && (
                    <button className="link-btn" style={{ width: "fit-content" }} onClick={() => setEditing(sel.id)}>
                      Edit this scene
                    </button>
                  )}
                </>
              )}
              {editing !== sel.id && sel.choices.some((c) => c.childId) && (
                <div className="next">
                  <span className="label">From here</span>
                  {sel.choices.map(
                    (c) =>
                      c.childId && (
                        <button
                          key={c.id}
                          onClick={() => {
                            const next = byId.get(c.childId!);
                            setSelected(c.childId!);
                            if (next) centreOn(next, Math.max(view.k, 0.5), 0.3);
                          }}
                        >
                          {c.label} →
                        </button>
                      ),
                  )}
                </div>
              )}
              <Link className="link-btn" style={{ width: "fit-content" }} href={board ? board.doors[sel.id] : `/story/${story.id}?at=${sel.id}`}>
                Read from here
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
