"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as I from "@/lib/inquiry";
import type { Inquiry as Q, Light, Run } from "@/lib/inquiry";
import { typeset } from "@/lib/typeset";
import type { Story } from "@/lib/types";
import Sketch, { Standing } from "./sketch";
import "./inquiry.css";

/** What is kept in the browser: where the reader is, and where they last decided something. */
type Kept = { run: Run; back: Run | null; said: string };

/** Where the picture brief is served, on a build that hosts it. */
const BRIEF = process.env.NEXT_PUBLIC_BRIEF;

const key = (id: string, at = "") => `inkfork:inquiry:${id}:${at}`;

/** A name as it stands inside a sentence. */
const lower = I.inSentence;

/** A place's name is written to the left of its mark when it would run off the map or into the next mark. */
function flipped(q: Q, id: string) {
  const p = q.places[id];
  return p.x > 70 || Object.values(q.places).some((o) => o !== p && o.x > p.x && o.x - p.x < 18 && Math.abs(o.y - p.y) < 7);
}

/** A fixed shuffle, so a chain's links sit in the same wrong order on every visit. */
function shuffled(links: string[]) {
  return links.map((l, i) => [l, (i * 7 + 3) % links.length] as const).sort((a, b) => a[1] - b[1]).map(([l]) => l);
}

export default function Inquiry({ story }: { story: Story }) {
  const q = story.inquiry as Q;
  // This component is only mounted in the browser, once the story has been fetched,
  // so the place the reader left off can be read straight away.
  const [kept] = useState<Kept | null>(() => {
    try {
      const k = JSON.parse(localStorage.getItem(key(story.id, story.updatedAt)) ?? "null") as Kept | null;
      return k?.run && q.scenes[k.run.scene] ? k : null;
    } catch {
      return null;
    }
  });
  /** ?at=<scene>&has=<marks>&page=<n> opens the story at one scene, for looking at a single screen. */
  const [jump] = useState<Run | null>(() => {
    try {
      const ask = new URLSearchParams(window.location.search);
      const at = ask.get("at");
      if (!at || !q.scenes[at]) return null;
      const there = I.enter(q, { ...I.begin(q), has: (ask.get("has") ?? "").split(",").filter(Boolean) }, at);
      // &page=<n> opens that page of the scene, as the canvas does.
      const page = Number(ask.get("page") ?? 1) - 1;
      const pages = q.scenes[there.scene].kind === "frames" ? I.framesOf(q, there).length : 1;
      return there.scene === at && page > 0 && page < pages ? { ...there, frame: page } : there;
    } catch {
      return null;
    }
  });
  const [run, setRun] = useState<Run>(() => jump ?? kept?.run ?? I.begin(q));
  const [back, setBack] = useState<Run | null>(kept?.back ?? null);
  /** The line under the picture when it is not the scene's own: an answer, a find. */
  const [said, setSaid] = useState(kept?.said ?? "");
  const [opened, setOpened] = useState(!!jump);
  /** A reader who comes back finds the doors shut again and goes on from the same page. */
  const [resuming, setResuming] = useState(!!kept);
  const [doors, setDoors] = useState<"shut" | "opening" | "gone">(jump ? "gone" : "shut");
  const [who, setWho] = useState<string | null>(null);
  const [thing, setThing] = useState<string | null>(null);
  /** Things gained by the last answer, to mark them in the satchel. */
  const [fresh, setFresh] = useState<string[]>([]);
  /** A reply that ends the visit: the scene to go to once it is read. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const [answers, setAnswers] = useState<[string, string] | null>(null);
  const [wrong, setWrong] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [purse, setPurse] = useState(false);
  /** The caption whose words have all been shown at once, by a click. */
  const [shown, setShown] = useState("");
  const closePurse = useCallback(() => {
    setPurse(false);
    setFresh([]);
  }, []);
  /** Who is speaking just now, so their mouth moves. */
  const [talking, setTalking] = useState<string | null>(null);
  useEffect(() => {
    if (!talking) return;
    const t = setTimeout(() => setTalking(null), Math.max(1600, Math.min(6500, said.length * 45)));
    return () => clearTimeout(t);
  }, [talking, said]);
  /** Questions already put, as "who:reply", to mark them. */
  const [put, setPut] = useState<string[]>([]);

  useEffect(() => {
    if (!opened) return;
    try {
      localStorage.setItem(key(story.id, story.updatedAt), JSON.stringify({ run, back, said } satisfies Kept));
    } catch {}
  }, [run, back, said, opened, story.id, story.updatedAt]);

  const scene = q.scenes[run.scene];
  const frames = I.framesOf(q, run);
  const frame = scene.kind === "frames" ? frames[Math.min(run.frame, frames.length - 1)] : null;
  const lastFrame = scene.kind === "frames" && run.frame >= frames.length - 1;
  const place = scene.kind === "town" && run.place ? q.places[run.place] : null;
  const carried = run.has.filter((k) => q.things[k]);

  /** Move to a new state of the story, clearing what belonged to the last moment. */
  const move = useCallback(
    (next: Run, line = "") => {
      // Remember the last place the reader was asked to decide, to come back to from an ending.
      const s = q.scenes[next.scene];
      if (next.scene !== run.scene && (s.kind !== "frames" || s.options)) setBack(next);
      setRun(next);
      setSaid(line);
      setWho(null);
      setThing(null);
      setLeaving(null);
      setAnswers(null);
      setWrong(0);
      setPurse(false);
      setTalking(null);
      if (next.scene !== run.scene) setCounts({});
    },
    [q, run.scene],
  );

  const forward = useCallback(() => {
    if (!opened) return setOpened(true);
    if (scene.kind !== "frames") return;
    if (lastFrame && (scene.options || scene.end)) return;
    setFresh([]);
    move(I.onward(q, run));
  }, [opened, scene, lastFrame, move, q, run]);
  const backward = useCallback(() => {
    if (scene.kind === "frames" && run.frame > 0) setRun({ ...run, frame: run.frame - 1 });
  }, [scene, run]);

  const keys = useRef({ forward, backward });
  useEffect(() => {
    keys.current = { forward, backward };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") setPurse(false);
      else if (e.key === "ArrowRight") keys.current.forward();
      else if (e.key === "ArrowLeft") keys.current.backward();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---------------------------------------------------------------- showing

  function ask(person: string, item: string) {
    if (place?.court || leaving || I.asksLeft(q, run) <= 0) return;
    const out = I.show(q, run, person, item);
    setRun(out.run);
    setSaid(out.said);
    setFresh(out.gained.filter((k) => q.things[k]));
    setLeaving(out.to ?? null);
    setWho(person);
    setThing(null);
    setPurse(false);
    // Only a line with speech in it moves the mouth.
    setTalking(/[\u2018']\w/.test(out.said) ? person : null);
  }

  function pickThing(id: string) {
    setFresh((f) => f.filter((k) => k !== id));
    if (scene.kind === "test") {
      const out = I.probe(q, run, id);
      setRun(out.run);
      setAnswers(out.said);
      setThing(id);
      return;
    }
    if (place && !place.court && who && !leaving && I.asksLeft(q, run) > 0) return ask(who, id);
    setThing(thing === id ? null : id);
  }

  function pickPerson(id: string) {
    setWho(who === id ? null : id);
  }

  // ---------------------------------------------------------------- picture

  let art = "hall";
  let layer: string | null = null;
  if (frame) art = frame.art;
  else if (place) art = place.art;
  else if (scene.kind !== "frames") art = scene.art;
  if (scene.kind === "search") layer = scene.spots.find((s) => s.id !== "chest" && !run.tried.includes(s.id))?.id ?? null;

  /** A picture that allows only so many visits counts them as days. */
  const days = scene.kind === "search" ? (scene.visits ?? 0) : 0;
  const total = scene.kind === "town" ? scene.days * scene.watches : days;
  const used = scene.kind === "town" || days ? (run.clock[run.scene] ?? 0) : 0;
  const when =
    scene.kind === "town" ? `Day ${Math.floor(used / scene.watches) + 1}, ${q.watchNames[used % scene.watches]}` : days ? `Day ${Math.min(used, days - 1) + 1}` : "";

  // ------------------------------------------------------------------ words

  let caption = "";
  if (!opened) caption = "";
  else if (frame) caption = I.fill(q, run, frame.text);
  else if (said) caption = said;
  else if (place) caption = I.arrival(q, run, run.place!);
  else if (scene.kind === "town") caption = `${when}. ${scene.text}`;
  else if (scene.kind !== "frames") caption = scene.text;

  const open = scene.kind === "search" ? I.spotsOpen(q, run) : [];
  const asking = place && !place.court && who ? I.questions(q, run, who) : [];
  const canShow = !!place && !place.court && !!who && !leaving && I.asksLeft(q, run) > 0;
  const people = place ? I.peopleAt(q, run) : [];
  const left = I.asksLeft(q, run);
  const names = place?.court ? I.nameable(q, run) : [];
  const placed = Object.values(counts).reduce((a, b) => a + b, 0);
  // A real picture, and the things in it that can be touched just now.
  const pic = (frame?.pic ? q.pictures?.[frame.pic] : undefined) ?? q.pictures?.[art];
  const shapes = pic?.shapes ?? {};
  // The pictures a reader can reach next are fetched ahead, so a page turns without waiting for its picture.
  const ahead = useMemo(() => {
    const srcOf = (id: string, i: number) => {
      const sc = q.scenes[id];
      if (!sc) return undefined;
      const fr = sc.kind === "frames" ? sc.frames[i] : undefined;
      const key = fr ? (fr.pic ?? fr.art) : "art" in sc ? sc.art : undefined;
      return key ? q.pictures?.[key]?.src : undefined;
    };
    const way = (n: unknown): string[] =>
      !n ? [] : typeof n === "string" ? [n] : Array.isArray(n) ? n.flatMap((x) => way((x as { to?: unknown }).to ?? x)) : [];
    const sc = q.scenes[run.scene] as unknown as { next?: unknown; out?: unknown; options?: { to?: unknown }[]; spots?: { to?: unknown }[]; frames?: { options?: { to?: unknown }[] }[] };
    const exits = [
      ...way(sc?.next),
      ...way(sc?.out),
      ...(sc?.options ?? []).flatMap((o) => way(o.to)),
      ...(sc?.spots ?? []).flatMap((o) => way(o.to)),
      ...(sc?.frames ?? []).flatMap((f) => (f.options ?? []).flatMap((o) => way(o.to))),
    ];
    const list = [1, 2, 3].map((d) => srcOf(run.scene, run.frame + d));
    for (const id of exits) list.push(srcOf(id, 0), srcOf(id, 1));
    return [...new Set(list.filter((x): x is string => !!x))];
  }, [q, run.scene, run.frame]);
  useEffect(() => {
    for (const src of ahead) {
      const im = new Image();
      im.decoding = "async";
      im.src = src;
    }
  }, [ahead]);
  // The picture just left stays underneath while the new one comes up, so the screen never goes dark between pages.
  const [under, setUnder] = useState<string | null>(null);
  // A story page drifts very slowly, like a camera on the painting. A touch scene stays still, so its outlines stay put.
  const drift = useMemo(() => (opened && scene.kind === "frames" && pic ? driftOf(pic.src) : null), [opened, scene.kind, pic]);
  const cam = useRef<{ t0: number; d: Drift | null }>({ t0: 0, d: null });
  const [underAt, setUnderAt] = useState<string | undefined>(undefined);
  useLayoutEffect(() => {
    // The picture just left is held where its drift had carried it, so the turn does not jump.
    setUnderAt(driftAt(cam.current.d, performance.now() - cam.current.t0));
    cam.current = { t0: performance.now(), d: drift };
  }, [pic?.src, drift]);
  useEffect(() => {
    const t = window.setTimeout(() => setUnder(pic?.src ?? null), 450);
    return () => window.clearTimeout(t);
  }, [pic?.src]);
  // The page read aloud, where the story has sound files. A new page cuts off the one before; "Voice off" is remembered.
  const hasVoice = useMemo(() => Object.values(q.scenes).some((sc) => (sc.kind === "frames" ? sc.frames.some((f) => f.voice) : sc.kind === "search" && !!sc.voice)), [q]);
  const voice = !opened ? undefined : frame ? frame.voice : scene.kind === "search" ? scene.voice : undefined;
  const nextVoice = scene.kind === "frames" ? frames[run.frame + 1]?.voice : undefined;
  const [sound, setSound] = useState(() => typeof window === "undefined" || window.localStorage.getItem("inkfork-voice") !== "off");
  useEffect(() => {
    window.localStorage.setItem("inkfork-voice", sound ? "on" : "off");
  }, [sound]);
  useEffect(() => {
    if (!voice || !sound) return;
    const a = new Audio(voice);
    // A browser may refuse sound before the first touch; the next page will speak.
    a.play().catch(() => {});
    const ahead = nextVoice ? new Audio() : null;
    if (ahead) {
      ahead.preload = "auto";
      ahead.src = nextVoice!;
    }
    return () => {
      a.pause();
      a.src = "";
    };
  }, [voice, nextVoice, sound]);
  const look = (s: (typeof open)[number]) => {
    const next = I.find(q, run, s.id);
    setFresh(s.gives.filter((k) => !run.has.includes(k) && q.things[k]));
    if (next.scene !== run.scene) return move(next);
    setRun(next);
    setSaid(s.say);
    // Only a line with speech in it moves the mouth.
    setTalking(/[\u2018']\w/.test(s.say) ? s.id : null);
  };
  const inPicture = !!place && !place.court && people.length > 0 && people.every((id) => shapes[id]);
  const touch: { id: string; label: string; on: boolean; act: () => void }[] =
    scene.kind === "search"
      ? [
          ...open.filter((s) => shapes[s.id]).map((s) => ({ id: s.id, label: s.label ?? "Look here", on: false, act: () => look(s) })),
          // A picture with a lid drawn on it can be left at any time by touching the lid.
          ...(shapes.lid && scene.next
            ? [{ id: "lid", label: scene.leave ?? "Close the lid", on: false, act: () => move(I.enter(q, run, I.resolve(run, scene.next!))) }]
            : []),
        ]
      : inPicture
        ? people.map((id) => ({ id, label: q.people[id].name, on: who === id, act: () => pickPerson(id) }))
        : [];
  const order = useMemo(() => (scene.kind === "chain" ? shuffled(scene.links) : []), [scene]);

  // The words come in a clause at a time; a click anywhere on the text shows them all.
  const clauses = caption.match(/[^.!?\u2026]+[.!?\u2026]+[\u2019\u201d'"]*\s*|.+$/g) ?? [];
  const where = place ? place.name : scene.title;
  const speaker = place && !place.court && who ? q.people[who].name : null;
  // The ledger is not shown: the story is watched, not kept in a notebook.
  const pursed = false;
  /** A page with nothing to decide: a click anywhere turns it. */
  const turning = opened && scene.kind === "frames" && !(lastFrame && (scene.options || scene.end));
  const restart = () => {
    setBack(null);
    setFresh([]);
    move(I.begin(q));
    setOpened(false);
    setDoors("shut");
    setResuming(false);
  };
  /** The two cloth doors part, and the story is told behind them. */
  const openDoors = () => {
    if (doors !== "shut") return;
    setOpened(true);
    setDoors("opening");
    window.setTimeout(() => setDoors("gone"), 1900);
  };

  return (
    <div className="ms">
      <Hand />
      <div
        className={opened ? `ms-folio${turning ? " turning" : ""}` : "ms-folio untold"}
        onClick={(e) => {
          if (turning && !(e.target as HTMLElement).closest("button, a, [role=button]")) forward();
        }}
      >
        {opened && (
          <header className="ms-head">
            {"clock" in scene && scene.clock && (
              <span className="ms-clock" key={scene.clock.join("|")}>
                <b>{scene.clock[0]}</b>
              </span>
            )}
            <p className="ms-where">
              {typeset(where)}
              {when ? <em>{when}</em> : "clock" in scene && scene.clock?.[1] ? <em className="ms-why">{scene.clock[1]}</em> : null}
            </p>
            {total > 0 && (
              <span className="ms-lamps" role="img" aria-label={`${when}; ${total - used} visits left`}>
                {Array.from({ length: total }, (_, i) => (
                  <Lamp key={i} out={i < used} now={i === used} gap={scene.kind === "town" && i > 0 && i % scene.watches === 0} />
                ))}
              </span>
            )}
            {/* The numbers match the picture brief, so they only show where the brief is linked. */}
            {q.numbers && (
              <span className="ms-no" hidden={!BRIEF}>
                Scene {q.numbers.scenes[run.scene]} · Picture{" "}
                {q.numbers.pictures[scene.kind === "frames" ? `${run.scene}-${run.frame + 1}` : scene.art === "map" ? "map" : run.scene]}
              </span>
            )}
            {BRIEF && (
              <a className="ms-again" href={BRIEF}>
                Picture brief
              </a>
            )}
            <Link className="ms-again" href="/">
              All stories
            </Link>
            <a className="ms-again" href={`/story/${story.id}/tree`}>
              Canvas
            </a>
            {hasVoice && (
              <button className="ms-again" suppressHydrationWarning onClick={() => setSound((on) => !on)} aria-pressed={sound}>
                {sound ? "Voice on" : "Voice off"}
              </button>
            )}
            <button className="ms-again" onClick={restart}>
              Begin again
            </button>
            {pursed && (
              <button
                className={`ms-purse${fresh.length ? " fresh" : ""}`}
                onClick={() => setPurse(true)}
                aria-haspopup="dialog"
                aria-label={`Open the ledger: ${carried.length} things carried and heard`}
              >
                <Shamsa />
                <b>{carried.length}</b>
              </button>
            )}
          </header>
        )}

        <div className="ms-mini">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {under && pic && under !== pic.src && <img className="ms-under" src={under} alt="" draggable={false} style={{ transform: underAt }} />}
          <div className="ms-pic" key={`${pic?.src ?? art}:${layer}`}>
            {pic ? (
              <div className={`ms-cam${drift ? " drifting" : ""}`} style={drift ? ({ "--from": driftAt(drift, 0), "--to": driftAt(drift, DRIFT_MS) } as React.CSSProperties) : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="ms-photo"
                  src={pic.src}
                  alt=""
                  draggable={false}
                  style={pic.zoom ? { transformOrigin: `${pic.zoom[0]}% ${pic.zoom[1]}%`, transform: `scale(${pic.zoom[2]})` } : undefined}
                />
                {opened && pic.lights && <Lights lights={pic.lights} />}
              </div>
            ) : (
              <>
                <Sketch art={art} layer={layer} />
                <span className="ms-stand">Placeholder drawing</span>
              </>
            )}

            {opened && frame && !(lastFrame && scene.kind === "frames" && (scene.options || scene.end)) && (
              <button className="ms-zone" onClick={forward} aria-label="Next" />
            )}

            {pic && talking && pic.mouths?.[talking] && <Mouth src={pic.src} at={pic.mouths[talking]} />}

            {opened &&
              scene.kind === "search" &&
              open
                .filter((s) => !shapes[s.id])
                .map((s) =>
                  scene.pins ? (
                    <button key={s.id} className={`ms-place${s.x > 70 ? " left" : ""}`} style={{ left: `${s.x}%`, top: `${s.y}%` }} onClick={() => look(s)}>
                      <i />
                      {typeset(s.label ?? "Look here")}
                    </button>
                  ) : (
                  <button
                    key={s.id}
                    className="ms-spot"
                    style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%` }}
                    aria-label={s.label ?? "Look here"}
                    onClick={() => look(s)}
                  />
                  ),
                )}

            {opened && touch.length > 0 && (
              <>
                <svg className="ms-shapes" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {touch.map((t) => (
                    <polygon
                      key={t.id}
                      className={t.on ? "on" : undefined}
                      points={shapes[t.id].map((p) => p.join(",")).join(" ")}
                      role="button"
                      tabIndex={0}
                      aria-label={t.label}
                      onClick={t.act}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          t.act();
                        }
                      }}
                    />
                  ))}
                </svg>
                {touch.map((t) => {
                  const xs = shapes[t.id].map((p) => p[0]);
                  const top = Math.min(...shapes[t.id].map((p) => p[1]));
                  return (
                    <span
                      key={t.id}
                      className={`ms-tag${t.on ? " on" : ""}${top < 24 ? " under" : ""}`}
                      style={t.id === "lid" ? { left: "80%", top: "15%" } : { left: `${(Math.min(...xs) + Math.max(...xs)) / 2}%`, top: `${Math.max(top, 20)}%` }}
                    >
                      {typeset(t.label)}
                    </span>
                  );
                })}
              </>
            )}

            {opened &&
              scene.kind === "town" &&
              !place &&
              I.placesOpen(q, run).map((id) => (
                <button
                  key={id}
                  className={`ms-place${run.has.includes(`at:${id}`) ? " seen" : ""}${flipped(q, id) ? " left" : ""}`}
                  style={{ left: `${q.places[id].x}%`, top: `${q.places[id].y}%` }}
                  onClick={() => {
                    const out = I.visit(q, run, id);
                    setFresh((q.places[id].gives ?? []).filter((k) => !run.has.includes(k) && q.things[k]));
                    move(out.run, out.said);
                  }}
                >
                  <i />
                  {typeset(q.places[id].name)}
                </button>
              ))}

            {opened && place && !place.court && !inPicture && (
              <div className="ms-people">
                {people.map((id) => (
                  <button key={id} className={who === id ? "on" : undefined} onClick={() => pickPerson(id)} aria-pressed={who === id}>
                    <span className="arch">
                      <Standing child={q.people[id].child} door={id === "door"} />
                    </span>
                    <b>{typeset(q.people[id].name)}</b>
                    <span>{typeset(q.people[id].role)}</span>
                  </button>
                ))}
              </div>
            )}

            {opened && scene.kind === "weigh" && (
              <div className="ms-plates">
                {scene.plates.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      const n = counts[p.id] ?? 0;
                      // A full hand puts one down; an empty hand takes one back from the plate.
                      if (placed < scene.tokens) setCounts({ ...counts, [p.id]: n + 1 });
                      else if (n > 0) setCounts({ ...counts, [p.id]: n - 1 });
                    }}
                  >
                    <span className="fruit">
                      {Array.from({ length: counts[p.id] ?? 0 }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                    <b>{p.name}</b>
                    <span>{typeset(p.line)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* The scene's name in the middle is only for pages still waiting on a painted picture; with one, the name at top left is enough. */}
          {opened && !pic && (
            <div className="ms-headpiece" key={`${where}|${when}`} aria-hidden>
              <span>
                <b>{typeset(where)}</b>
                {when && <em>{when}</em>}
              </span>
            </div>
          )}

          {doors !== "gone" && (
            <div className={`ms-doors ${doors}`}>
              <i className="ms-door l" aria-hidden />
              <i className="ms-door r" aria-hidden />
              <button className="ms-title" onClick={openDoors} aria-label={`${resuming ? "Continue" : "Begin"} ${story.title}`} disabled={doors !== "shut"}>
                {q.titleCard ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="ms-card" src={q.titleCard} alt={story.title} draggable={false} />
                ) : (
                  <span className="ms-unwan">
                    <Shamsa />
                    {q.arabic && (
                      <span className="ar" lang="ar" dir="rtl">
                        {q.arabic}
                      </span>
                    )}
                    <strong>{typeset(story.title)}</strong>
                    <em>{resuming ? "Continue" : "Begin"}</em>
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {opened && (
          <section className={scene.kind === "search" ? "ms-text top" : "ms-text"} onClick={() => setShown(caption)}>
            <Corner /> <Corner /> <Corner /> <Corner />
            {speaker && <p className="ms-rubric">{typeset(speaker)}</p>}

            {scene.kind === "test" ? (
              <div className="ms-claims">
                {scene.claimants.map((name, i) => (
                  <div key={name}>
                    <p className="ms-rubric">{name}</p>
                    <p>{answers ? typeset(answers[i]) : typeset(i === 0 ? caption : "")}</p>
                    {run.tried.length >= scene.need && (
                      <button className="ms-choice" onClick={() => move(I.believe(q, run, i as 0 | 1))}>
                        Believe him
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className={`ms-caption${shown === caption ? " now" : ""}`} key={caption} aria-live="polite">
                {clauses.map((c, i) => (
                  <span key={i} style={{ animationDelay: `${i * 0.12}s` }}>
                    {penned(c)}
                  </span>
                ))}
              </p>
            )}

            {scene.kind === "frames" && lastFrame && scene.options && (
              <ul className="ms-choices">
                {scene.options.map((o) => (
                  <li key={o.label}>
                    <button className="ms-choice" onClick={() => move(I.choose(q, run, o))}>
                      {typeset(o.label)}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {scene.kind === "frames" && lastFrame && scene.end && (
              <div className="ms-end">
                <strong>The end</strong>
                <span>{typeset(scene.end)}</span>
                <ul className="ms-choices">
                  {back && (
                    <li>
                      <button className="ms-choice" onClick={() => move(back)}>
                        Go back to the last decision
                      </button>
                    </li>
                  )}
                  <li>
                    <button
                      className="ms-choice"
                      onClick={() => {
                        setBack(null);
                        setFresh([]);
                        move(I.begin(q));
                      }}
                    >
                      Start the story again
                    </button>
                  </li>
                </ul>
              </div>
            )}

            {scene.kind === "search" &&
              (open.length || !scene.next ? (
                <p className="ms-hint">{scene.hint ?? "Touch the picture where you want to look."}</p>
              ) : (
                <button className="ms-go" onClick={() => move(I.enter(q, run, I.resolve(run, scene.next!)))}>
                  {scene.leave ?? "Close the lid"}
                </button>
              ))}

            {scene.kind === "town" && !place && <p className="ms-hint">Touch a place on the map to go there.</p>}

            {place && !place.court && who && !leaving && left > 0 && (
              <ul className="ms-choices" aria-label={`Ask ${lower(q.people[who].name)}`}>
                {asking.map((a) => (
                  <li key={a.id}>
                    <button
                      className={put.includes(`${who}:${a.id}`) ? "ms-choice put" : "ms-choice"}
                      onClick={() => {
                        setPut((p) => [...p, `${who}:${a.id}`]);
                        ask(who, a.thing);
                      }}
                    >
                      {typeset(a.ask)}
                    </button>
                  </li>
                ))}
                {!asking.length && <li className="ms-hint">Ja{"\u2019"}far has nothing to ask {lower(q.people[who].name)} yet.</li>}
              </ul>
            )}

            {place &&
              !place.court &&
              (leaving ? (
                <button className="ms-go" onClick={() => move(I.enter(q, run, leaving))}>
                  Go on
                </button>
              ) : (
                <p className="ms-foot">
                  <span className="ms-hint">
                    {left > 0
                      ? who
                        ? "Choose a question."
                        : people.length
                          ? "Touch someone to speak with them."
                          : "There is nobody here to ask."
                      : "That is all there is time for here."}
                  </span>
                  <span className="ms-tally" role="img" aria-label={`${left} questions left here`}>
                    {Array.from({ length: scene.kind === "town" ? scene.asks : 0 }, (_, i) => (
                      <i key={i} className={i < left ? undefined : "gone"} />
                    ))}
                  </span>
                  <button className="ms-exit" onClick={() => move(I.leave(q, run))}>
                    Leave
                  </button>
                </p>
              ))}

            {place?.court && (
              <div className="ms-court">
                <p className="ms-sheet">
                  {"\u201cI name "}
                  <b className={who ? "set" : undefined}>{who ? lower(q.people[who].name) : "who?"}</b>
                  {". My proof is "}
                  <b className={thing ? "set" : undefined}>{thing ? lower(q.things[thing].name) : "what?"}</b>
                  {".\u201d"}
                </p>
                {names.length ? (
                  <>
                    <div className="ms-fill">
                      <span>Who</span>
                      {names.map((id) => (
                        <button key={id} className={who === id ? "on" : undefined} onClick={() => setWho(who === id ? null : id)}>
                          {typeset(q.people[id].name)}
                        </button>
                      ))}
                    </div>
                    <div className="ms-fill">
                      <span>Proof</span>
                      {carried.map((id) => (
                        <button key={id} className={thing === id ? "on" : undefined} onClick={() => setThing(thing === id ? null : id)}>
                          {typeset(q.things[id].name)}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="ms-hint">There is nobody yet that Ja{"\u2019"}far could name.</p>
                )}
                <p className="ms-foot">
                  {who && thing && (
                    <button className="ms-go" onClick={() => move(I.accuse(q, run, who, thing))}>
                      Say it
                    </button>
                  )}
                  <button className="ms-exit" onClick={() => move(I.leave(q, run))}>
                    Say nothing and go
                  </button>
                </p>
              </div>
            )}

            {scene.kind === "test" && (
              <>
                <ul className="ms-choices row" aria-label="Ask them both">
                  {Object.keys(scene.answers)
                    .filter((id) => carried.includes(id) && !run.tried.includes(id))
                    .map((id) => (
                      <li key={id}>
                        <button className="ms-choice" onClick={() => pickThing(id)}>
                          {typeset(`Ask about ${lower(q.things[id].name)}`)}
                        </button>
                      </li>
                    ))}
                </ul>
                <p className="ms-hint">
                  {run.tried.length < scene.need ? "Ask them both about what was in the chest." : "Ask about more, or choose whom to believe."}
                </p>
              </>
            )}

            {scene.kind === "chain" && (
              <div className="ms-chain">
                <ol>
                  {run.tried.map((l) => (
                    <li key={l}>{typeset(l)}</li>
                  ))}
                  {run.tried.length < scene.links.length && <li className="next">{wrong ? typeset(scene.miss) : "\u2026"}</li>}
                </ol>
                <ul className="ms-choices row" key={wrong}>
                  {order
                    .filter((l) => !run.tried.includes(l))
                    .map((l) => (
                      <li key={l}>
                        <button
                          className="ms-choice"
                          onClick={() => {
                            const out = I.link(q, run, l);
                            if (out.wrong) return setWrong(wrong + 1);
                            setWrong(0);
                            if (out.run.scene !== run.scene) move(out.run);
                            else setRun(out.run);
                          }}
                        >
                          {typeset(l)}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {scene.kind === "weigh" && (
              <p className="ms-foot">
                <span className="ms-hand" role="img" aria-label={`${scene.tokens - placed} apples in hand`}>
                  {Array.from({ length: scene.tokens - placed }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                <span className="ms-hint">{placed < scene.tokens ? "Touch a dish to put an apple on it." : "Touch a dish to take one back."}</span>
                {placed >= scene.tokens && (
                  <button className="ms-go" onClick={() => move(I.weigh(q, run, counts))}>
                    Let them lie
                  </button>
                )}
              </p>
            )}

            {frame && frames.length > 1 && (
              <span className="ms-ticks" aria-hidden>
                {frames.map((_, i) => (
                  <i key={i} className={i <= run.frame ? "on" : undefined} />
                ))}
              </span>
            )}
          </section>
        )}

        {opened && purse && (
          <div className="ms-veil" onClick={closePurse}>
            <div className="ms-ledger" role="dialog" aria-modal="true" aria-label="What Ja'far carries and knows" onClick={(e) => e.stopPropagation()}>
              <Corner /> <Corner /> <Corner /> <Corner />
              <h2>Ja{"\u2019"}far{"\u2019"}s ledger</h2>
              {(["thing", "word"] as const).map((kind) => {
                const of = carried.filter((id) => q.things[id].kind === kind);
                if (!of.length) return null;
                return (
                  <section key={kind}>
                    <h3>{kind === "thing" ? "Things carried" : "Things heard"}</h3>
                    <ul>
                      {of.map((id) => (
                        <li key={id} className={fresh.includes(id) ? "fresh" : undefined}>
                          {kind === "thing" ? <Bundle /> : <Word />}
                          <b>{typeset(q.things[id].name)}</b>
                          <span>{typeset(q.things[id].note)}</span>
                          {canShow && who && (
                            <button className="ms-choice" onClick={() => ask(who, id)}>
                              {kind === "thing" ? "Show it to" : "Put it to"} {lower(q.people[who].name)}
                            </button>
                          )}
                          {scene.kind === "test" && !run.tried.includes(id) && (
                            <button
                              className="ms-choice"
                              onClick={() => {
                                pickThing(id);
                                closePurse();
                              }}
                            >
                              Ask them both about it
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              <button className="ms-exit" onClick={closePurse} autoFocus>
                Close the ledger
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ ornaments, drawn here

/** A sunburst medallion: the mark of the ledger. */
/** Words between *stars* in a story's text are a thought or a stress, and are set in the pen-like italic. */
function penned(text: string) {
  return typeset(text)
    .split(/\*([^*]+)\*/)
    .map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part.replace(/\*/g, "")));
}

/** The pointer: a small hand that follows the mouse, swells as it nears something to touch, turns gold over it and dips when pressed. */
function Hand() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const root = el?.parentElement;
    if (!el || !root || !window.matchMedia("(pointer: fine)").matches) return;
    const REACH = 150; // how far off, in pixels, a button starts to draw the hand out
    const touchable = "button:not(:disabled):not(.ms-zone), a, [role=button]";
    let x = 0;
    let y = 0;
    let due = 0;
    const draw = () => {
      due = 0;
      let near = REACH;
      for (const t of root.querySelectorAll(touchable)) {
        // The title's button is the whole window; the card on it is what the hand answers to.
        const r = (t.querySelector(".ms-card, .ms-unwan") ?? t).getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
        if (d < near) near = d;
      }
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.setProperty("--grow", (1 + 0.75 * (1 - near / REACH) ** 2).toFixed(3));
      el.classList.toggle("over", near === 0);
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      x = e.clientX;
      y = e.clientY;
      root.classList.add("handed");
      el.classList.add("seen");
      if (!due) due = requestAnimationFrame(draw);
    };
    const down = () => el.classList.add("press");
    const up = () => {
      el.classList.remove("press");
      if (!due) due = requestAnimationFrame(draw);
    };
    const gone = () => el.classList.remove("seen");
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    document.documentElement.addEventListener("pointerleave", gone);
    // The page under a still pointer changes when a scene turns; look again now and then.
    const again = window.setInterval(() => !due && (due = requestAnimationFrame(draw)), 300);
    return () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("pointerleave", gone);
      window.clearInterval(again);
      cancelAnimationFrame(due);
      root.classList.remove("handed");
    };
  }, []);
  return (
    <div className="ms-pointer" ref={ref} aria-hidden>
      <i />
    </div>
  );
}

function Shamsa() {
  return (
    <svg className="ms-shamsa" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18" />
      <rect x="8.5" y="8.5" width="23" height="23" />
      <rect x="8.5" y="8.5" width="23" height="23" transform="rotate(45 20 20)" />
      <circle cx="20" cy="20" r="6.5" className="eye" />
    </svg>
  );
}

/** A split-leaf corner piece. Four of them sit in the corners of a ruled frame. */
function Corner() {
  return (
    <svg className="ms-corner" viewBox="0 0 30 30" aria-hidden>
      <path d="M2 28C2 13 13 2 28 2" />
      <path d="M7 24c0-7 4-12 11-13-1 7-5 11-11 13z" />
      <circle cx="23" cy="7" r="1.6" />
    </svg>
  );
}

/** An oil lamp: one for each part of a day. A spent one has no flame. */
function Lamp({ out, now, gap }: { out: boolean; now: boolean; gap: boolean }) {
  return (
    <svg className={`ms-lamp${out ? " out" : ""}${now ? " now" : ""}${gap ? " gap" : ""}`} viewBox="0 0 24 24" aria-hidden>
      <path className="flame" d="M17.500 11.500c-1.600-1.400-1.300-3.300.2-5 .3 1.700 1.800 2.500 1.300 4.300-.2.600-.8.900-1.500.7z" />
      <path d="M2 14.500c1.500-.5 3-.5 4.200.2C7.500 13.200 9.500 12.500 12 12.500c3 0 5 .5 6.500 0l2-1c.5 1.500-.5 3-2.500 3.800-.6 2.700-3 4.200-6 4.200s-5.300-1.300-6-3.600C4.300 16 2.800 15.400 2 14.500z" />
    </svg>
  );
}

/** A tied bundle, for a thing carried. */
function Bundle() {
  return (
    <svg className="ms-icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M8 8.500C5 11 4 14.500 5 17.500c.7 2.200 2.800 3 7 3s6.300-.8 7-3c1-3 0-6.500-3-9" />
      <path d="M7.500 8.500h9M9 8.500C8 7 7.800 5.500 8.500 4.500c1.200.7 2.300.7 3.500.1 1.200.6 2.300.6 3.500-.1.700 1 .5 2.500-.5 4" />
    </svg>
  );
}

/** A curl of speech, for a thing heard. */
function Word() {
  return (
    <svg className="ms-icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M4 12c0-4 3.500-7 8-7s8 3 8 7-3.500 7-8 7c-1 0-2-.1-2.900-.4L5 20l1.200-3.300C4.800 15.500 4 13.800 4 12z" />
      <path d="M9 11.500h6M9 14h4" />
    </svg>
  );
}

/**
 * A speaking mouth, made from the picture itself: the jaw is a copy of the picture
 * below the line of the lips, and it drops a little, over a dark gap, while the person talks.
 */
/** A slow move of the camera over a still picture: where it starts and ends, as scale and a shift in percent. */
type Drift = { s: [number, number]; x: [number, number]; y: [number, number] };
const DRIFT_MS = 26000;

/** Each picture always gets the same move, picked from its address: in, out, or across. */
function driftOf(src: string): Drift {
  let h = 0;
  for (let i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) >>> 0;
  const side = h & 4 ? 1 : -1;
  const lift = h & 8 ? 0.4 : -0.4;
  switch (h % 4) {
    case 0:
      return { s: [1.02, 1.075], x: [0, 0.5 * side], y: [0, lift] };
    case 1:
      return { s: [1.075, 1.02], x: [0.5 * side, 0], y: [lift, 0] };
    default:
      return { s: [1.055, 1.055], x: [-1.3 * side, 1.3 * side], y: [lift, -lift] };
  }
}

/** The drift as a CSS transform, `ms` after it began. It holds at its end. */
function driftAt(d: Drift | null, ms: number): string | undefined {
  if (!d || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return undefined;
  const p = Math.max(0, Math.min(1, ms / DRIFT_MS));
  const at = ([a, b]: [number, number]) => (a + (b - a) * p).toFixed(4);
  return `translate(${at(d.x)}%, ${at(d.y)}%) scale(${at(d.s)})`;
}

/** A number from 0 to 1 that is always the same for the same seed. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Small moving light over a still picture: lamp flames, dust in a shaft of light, glints on water. */
function Lights({ lights }: { lights: Light[] }) {
  return (
    <span className="ms-lights" aria-hidden>
      {lights.map((l, n) =>
        l.kind === "flame" ? (
          <i
            key={n}
            className="ms-flame"
            style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.r ?? 8}%`, animationDelay: `${-chance(n + l.x) * 5}s`, animationDuration: `${3.4 + chance(n + l.y) * 2.2}s` }}
          />
        ) : (
          Array.from({ length: l.kind === "dust" ? Math.round((l.w * l.h) / 110) + 8 : Math.round((l.w * l.h) / 60) + 6 }, (_, i) => {
            const k = n * 97 + i;
            return (
              <i
                key={`${n}-${i}`}
                className={l.kind === "dust" ? "ms-mote" : "ms-glint"}
                style={
                  {
                    left: `${l.x + chance(k) * l.w}%`,
                    top: `${l.y + chance(k + 0.5) * l.h}%`,
                    "--size": (0.6 + chance(k + 1.5) * 0.9).toFixed(2),
                    "--dx": `${(chance(k + 2.5) - 0.3) * 4}vw`,
                    "--dy": `${-(0.5 + chance(k + 3.5) * 2.5)}vw`,
                    animationDelay: `${-chance(k + 4.5) * 14}s`,
                    animationDuration: l.kind === "dust" ? `${10 + chance(k + 5.5) * 9}s` : `${2.2 + chance(k + 5.5) * 3.2}s`,
                  } as React.CSSProperties
                }
              />
            );
          })
        ),
      )}
    </span>
  );
}

function Mouth({ src, at: [x, y, w] }: { src: string; at: [number, number, number] }) {
  const bw = w * 2.2;
  const bh = (w * 1.6 * 16) / 9;
  const left = x - bw / 2;
  return (
    <span className="ms-mouth" aria-hidden>
      <i style={{ left: `${x - w * 0.42}%`, top: `${y}%`, width: `${w * 0.84}%`, height: `${(w * 0.5 * 16) / 9}%` }} />
      <b
        style={{
          left: `${left}%`,
          top: `${y}%`,
          width: `${bw}%`,
          height: `${bh}%`,
          backgroundImage: `url(${src})`,
          backgroundSize: `${10000 / bw}% ${10000 / bh}%`,
          backgroundPosition: `${(left / (100 - bw)) * 100}% ${(y / (100 - bh)) * 100}%`,
        }}
      />
    </span>
  );
}
