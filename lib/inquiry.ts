/**
 * An inquiry: a story the reader works out instead of steering. They search
 * pictures, carry what they find, show it to people, and say what happened.
 * Everything here is plain data plus pure functions, so the reader page and
 * scripts/check-inquiry.mjs run the same rules.
 */

/** True when every `has` is held, none of `not` is, and (if given) at least one of `any` is. */
export interface Cond {
  has?: string[];
  not?: string[];
  any?: string[];
}

/** Something carried: an object from a scene, or a thing the reader now knows. */
export interface Thing {
  name: string;
  note: string;
  /** "thing" can be handed over; "word" is something heard. */
  kind: "thing" | "word";
}

export interface Person {
  name: string;
  role: string;
  /** Can be named before the judge once this holds. Unset: never. */
  nameable?: Cond;
  /** What they say to anything that means nothing to them, in turn. */
  shrug: string[];
  /** Drawn smaller. */
  child?: boolean;
}

export interface Line {
  text: string;
  when?: Cond;
}

export interface Place {
  name: string;
  /** Placeholder drawing, and the words a picture model would be given. */
  art: string;
  prompt: string;
  /** Where it sits on the map, in hundredths of the frame. */
  x: number;
  y: number;
  when?: Cond;
  /** First line whose condition holds is read on arriving. */
  arrive: Line[];
  gives?: string[];
  people: { who: string; when?: Cond }[];
  /** The judge sits here: the reader may name someone instead of asking. */
  court?: { text: string; to: string };
}

/** What one person says when shown one thing. The first that fits is used. */
export interface Reply {
  who: string;
  show: string | string[];
  when?: Cond;
  /** The question that draws this reply, in the asker's words. */
  ask?: string;
  say: string;
  gives?: string[];
  /** Leave the town for this scene once the reply is read. */
  to?: string;
}

export type Light = { kind: "flame"; x: number; y: number; r?: number } | { kind: "dust" | "water"; x: number; y: number; w: number; h: number };

export type Next = string | { when?: Cond; to: string }[];

export interface Frame {
  text: string;
  art: string;
  /** A painting of this one moment, by its name in `pictures`. Without it the frame shows the picture of its `art`. */
  pic?: string;
  /** The page read aloud: the address of a sound file. */
  voice?: string;
  prompt: string;
  when?: Cond;
  gives?: string[];
}

export interface Option {
  label: string;
  /** A mark "named:<person>" also sets who was named before the judge. */
  gives?: string[];
  /** Marks taken away again. One that ends in ":" takes every mark that starts with it. */
  drops?: string[];
  to: Next;
}

export type Scene =
  | {
      kind: "frames";
      title: string;
      /** Shown at the top of the window like a clock: the count ("Day 2 of 3") and what it counts toward. */
      clock?: [string, string];
      frames: Frame[];
      /** Asked under the last frame; without them the scene runs on to `next`. */
      options?: Option[];
      next?: Next;
      /** An ending, and what kind. */
      end?: string;
    }
  | {
      kind: "search";
      title: string;
      clock?: [string, string];
      art: string;
      prompt: string;
      text: string;
      /** The scene's words read aloud: the address of a sound file. */
      voice?: string;
      /** Layers of the picture, found in any order unless `after` names another. */
      spots: {
        id: string;
        x: number;
        y: number;
        w: number;
        h: number;
        after?: string;
        when?: Cond;
        say: string;
        gives: string[];
        /** The act of looking here, for players that can only offer options. */
        label?: string;
        /** Touching it leaves for this scene: a place on a map, a door. */
        to?: Next;
      }[];
      /** Where the story goes once everything is found. A picture left only through its spots has none. */
      next?: Next;
      /** Spots without an outline are shown as a named mark, as on a map. */
      pins?: boolean;
      /** How many times the reader may leave through a spot; after that the scene is passed through to `out`. */
      visits?: number;
      out?: Next;
      /** The words on the way out, in place of "Close the lid". */
      leave?: string;
      hint?: string;
    }
  | {
      kind: "town";
      title: string;
      art: string;
      prompt: string;
      text: string;
      days: number;
      watches: number;
      /** Showings allowed in one visit. */
      asks: number;
      places: string[];
      /** Where the story goes when the days are gone. */
      out: Next;
    }
  | {
      kind: "test";
      title: string;
      art: string;
      prompt: string;
      text: string;
      /** Two people who say the same thing. */
      claimants: [string, string];
      answers: Record<string, [string, string]>;
      other: [string, string];
      /** Questions to ask before choosing whom to believe. */
      need: number;
      believe: [Next, Next];
    }
  | {
      kind: "chain";
      title: string;
      art: string;
      prompt: string;
      text: string;
      /** In the true order. Shown shuffled. */
      links: string[];
      miss: string;
      next: Next;
    }
  | {
      kind: "weigh";
      title: string;
      art: string;
      prompt: string;
      text: string;
      tokens: number;
      plates: { id: string; name: string; line: string; to: string }[];
      /** When no plate holds more than the others. */
      even: string;
    };

export interface Inquiry {
  /** Marks the story keeps that are not things, so the check can tell a mark from a misspelt thing. */
  marks?: string[];
  /** Scene and picture numbers in reading order, as the picture brief counts them. */
  numbers?: { order: string[]; scenes: Record<string, number>; pictures: Record<string, number> };
  /** The title in Arabic, for the title page. */
  arabic?: string;
  /** A painted title card, laid across the doors in place of the lettered label. */
  titleCard?: string;
  /**
   * Real pictures, by the name of the drawing they stand in for. `shapes` are outlines of the
   * things in the picture a reader can touch, in percent of the picture, named by search spot or person.
   * `zoom` shows a part of the picture: the point to hold still (percent) and how far in.
   */
  pictures?: Record<
    string,
    {
      src: string;
      shapes?: Record<string, [number, number][]>;
      zoom?: [number, number, number];
      /** Where each person's mouth is: centre x, the line of the lips y, and its width, in percent. It moves while they speak. */
      mouths?: Record<string, [number, number, number]>;
      /** Small moving light laid over the still picture, placed in percent: a lamp flame at a point, dust in a shaft of light, glints on water. */
      lights?: Light[];
    }
  >;
  start: string;
  watchNames: string[];
  things: Record<string, Thing>;
  people: Record<string, Person>;
  places: Record<string, Place>;
  replies: Reply[];
  scenes: Record<string, Scene>;
  /**
   * For players that can only offer options (scripts/to-ncp-video.mjs): a few named lines of
   * inquiry through each town, as [place, person, thing] showings played out by the same rules.
   * `accuse` then names someone at the court; `wait` lets the days run out.
   */
  roads?: Record<string, { label: string; when?: Cond; steps: [string, string, string][]; accuse?: string; wait?: boolean }[]>;
}

/** Where one reader is. Small and serialisable: it is kept in the browser. */
export interface Run {
  scene: string;
  frame: number;
  /** Things carried, things known and marks the story keeps, in the order gained. */
  has: string[];
  /** Watches used, by town scene. */
  clock: Record<string, number>;
  /** In a town: the place being visited and showings used there. */
  place: string | null;
  asked: number;
  /** How often each person has shrugged, so their lines take turns. */
  shrugs: Record<string, number>;
  /** Who was named before the judge, and on what. */
  named: string | null;
  proof: string | null;
  /** Test scenes: things already asked about. Chain scenes: links placed. */
  tried: string[];
}

export const begin = (q: Inquiry): Run => enter(q, { scene: q.start, frame: 0, has: [], clock: {}, place: null, asked: 0, shrugs: {}, named: null, proof: null, tried: [] }, q.start);

export function holds(run: Run, when?: Cond) {
  if (!when) return true;
  if (when.has?.some((k) => !run.has.includes(k))) return false;
  if (when.not?.some((k) => run.has.includes(k))) return false;
  if (when.any && !when.any.some((k) => run.has.includes(k))) return false;
  return true;
}

export function give(run: Run, keys?: string[]): Run {
  const add = (keys ?? []).filter((k) => !run.has.includes(k));
  return add.length ? { ...run, has: [...run.has, ...add] } : run;
}

export function resolve(run: Run, next: Next): string {
  if (typeof next === "string") return next;
  const hit = next.find((n) => holds(run, n.when));
  if (!hit) throw new Error("no way on");
  return hit.to;
}

/** The frames of a scene that this reader sees. */
export function framesOf(q: Inquiry, run: Run): Frame[] {
  const scene = q.scenes[run.scene];
  return scene.kind === "frames" ? scene.frames.filter((f) => holds(run, f.when)) : [];
}

/** Arrive at a scene. Frames hand over what they give as they are reached. */
export function enter(q: Inquiry, run: Run, id: string): Run {
  const scene = q.scenes[id];
  if (!scene) throw new Error(`no scene ${id}`);
  let next: Run = { ...run, scene: id, frame: 0, place: null, asked: 0, tried: [] };
  if (scene.kind === "frames") next = give(next, framesOf(q, next)[0]?.gives);
  // A town whose days are already gone is passed straight through.
  if (scene.kind === "town" && (next.clock[id] ?? 0) >= scene.days * scene.watches) return enter(q, next, resolve(next, scene.out));
  if (scene.kind === "search" && scene.visits && scene.out && (next.clock[id] ?? 0) >= scene.visits) return enter(q, next, resolve(next, scene.out));
  return next;
}

/** Turn to the next frame, or leave the scene after its last. */
export function onward(q: Inquiry, run: Run): Run {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "frames") return run;
  const frames = framesOf(q, run);
  if (run.frame < frames.length - 1) return give({ ...run, frame: run.frame + 1 }, frames[run.frame + 1].gives);
  if (scene.options || scene.end || !scene.next) return run;
  return enter(q, run, resolve(run, scene.next));
}

export function choose(q: Inquiry, run: Run, option: Option): Run {
  const named = option.gives?.find((k) => k.startsWith("named:"));
  const drops = [...(option.drops ?? []), ...(named ? ["named:"] : [])];
  const kept = run.has.filter((k) => !drops.some((d) => (d.endsWith(":") ? k.startsWith(d) : k === d)));
  const after = give({ ...run, has: kept, named: named ? named.slice(6) : drops.includes("named:") ? null : run.named }, option.gives);
  return enter(q, after, resolve(after, option.to));
}

/** A searched picture: what can be found now, and whether it is all found. */
export function spotsOpen(q: Inquiry, run: Run) {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "search") return [];
  return scene.spots.filter((s) => !run.tried.includes(s.id) && (!s.after || run.tried.includes(s.after)) && holds(run, s.when));
}

/** Visits left in a picture that allows only so many. */
export function visitsLeft(q: Inquiry, run: Run) {
  const scene = q.scenes[run.scene];
  return scene.kind === "search" && scene.visits ? scene.visits - (run.clock[run.scene] ?? 0) : 0;
}

export function find(q: Inquiry, run: Run, spotId: string): Run {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "search") return run;
  const spot = spotsOpen(q, run).find((s) => s.id === spotId);
  if (!spot) return run;
  const found = give({ ...run, tried: [...run.tried, spot.id] }, spot.gives);
  if (!spot.to) return found;
  // Leaving through a spot is a visit spent.
  const clock = scene.visits ? { ...found.clock, [run.scene]: (found.clock[run.scene] ?? 0) + 1 } : found.clock;
  return enter(q, { ...found, clock }, resolve(found, spot.to));
}

// ------------------------------------------------------------------ the town

export function watchesLeft(q: Inquiry, run: Run) {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "town") return 0;
  return scene.days * scene.watches - (run.clock[run.scene] ?? 0);
}

export function placesOpen(q: Inquiry, run: Run) {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "town") return [];
  return scene.places.filter((id) => holds(run, q.places[id].when));
}

export function peopleAt(q: Inquiry, run: Run) {
  if (!run.place) return [];
  return q.places[run.place].people.filter((p) => holds(run, p.when)).map((p) => p.who);
}

export function arrival(q: Inquiry, run: Run, placeId: string) {
  return q.places[placeId].arrive.find((l) => holds(run, l.when))?.text ?? "";
}

/** Go somewhere. The watch is spent when the reader leaves. */
export function visit(q: Inquiry, run: Run, placeId: string): { run: Run; said: string } {
  const said = arrival(q, run, placeId);
  return { run: give({ ...run, place: placeId, asked: 0 }, [`at:${placeId}`, ...(q.places[placeId].gives ?? [])]), said };
}

/** Leave a place: a watch has gone. When none are left the town is over. */
export function leave(q: Inquiry, run: Run): Run {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "town" || !run.place) return run;
  const used = (run.clock[run.scene] ?? 0) + 1;
  const next = { ...run, place: null, asked: 0, clock: { ...run.clock, [run.scene]: used } };
  return used >= scene.days * scene.watches ? enter(q, next, resolve(next, scene.out)) : next;
}

export function asksLeft(q: Inquiry, run: Run) {
  const scene = q.scenes[run.scene];
  return scene.kind === "town" ? scene.asks - run.asked : 0;
}

/** Show one thing to one person. `to` is set when the answer ends the visit and the town. */
export function show(q: Inquiry, run: Run, who: string, thing: string): { run: Run; said: string; gained: string[]; to?: string } {
  const reply = q.replies.find(
    (r) => r.who === who && (Array.isArray(r.show) ? r.show.includes(thing) : r.show === thing) && holds(run, r.when),
  );
  const asked = { ...run, asked: run.asked + 1 };
  if (!reply) {
    const lines = q.people[who].shrug;
    const n = run.shrugs[who] ?? 0;
    return { run: { ...asked, shrugs: { ...run.shrugs, [who]: n + 1 } }, said: lines[n % lines.length], gained: [] };
  }
  const gained = (reply.gives ?? []).filter((k) => !run.has.includes(k));
  return { run: give(asked, reply.gives), said: reply.say, gained, to: reply.to };
}

/**
 * What can be asked of someone just now: one question for each reply that something
 * carried would draw from them. `thing` is what to show to get it.
 */
export function questions(q: Inquiry, run: Run, who: string): { id: number; thing: string; ask: string }[] {
  const out: { id: number; thing: string; ask: string }[] = [];
  for (const thing of run.has) {
    if (!q.things[thing]) continue;
    const id = q.replies.findIndex(
      (r) => r.who === who && (Array.isArray(r.show) ? r.show.includes(thing) : r.show === thing) && holds(run, r.when),
    );
    if (id < 0 || out.some((o) => o.id === id)) continue;
    out.push({ id, thing, ask: q.replies[id].ask ?? `Ask about ${inSentence(q.things[thing].name)}` });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Who can be named before the judge. */
export function nameable(q: Inquiry, run: Run) {
  return Object.keys(q.people).filter((id) => q.people[id].nameable && holds(run, q.people[id].nameable));
}

/** Name someone on some proof. The story remembers who, as `named:<id>`. */
export function accuse(q: Inquiry, run: Run, who: string, proof: string): Run {
  const place = run.place ? q.places[run.place] : null;
  const scene = q.scenes[run.scene];
  if (!place?.court || scene.kind !== "town") return run;
  // The visit costs its watch even though the story moves on from here.
  const clock = { ...run.clock, [run.scene]: (run.clock[run.scene] ?? 0) + 1 };
  const has = [...run.has.filter((k) => !k.startsWith("named:")), `named:${who}`];
  return enter(q, { ...run, has, clock, named: who, proof }, place.court.to);
}

// ------------------------------------------------------------- other scenes

/** Ask both claimants about one thing. */
export function probe(q: Inquiry, run: Run, thing: string): { run: Run; said: [string, string] } {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "test") return { run, said: ["", ""] };
  return {
    run: run.tried.includes(thing) ? run : { ...run, tried: [...run.tried, thing] },
    said: scene.answers[thing] ?? scene.other,
  };
}

export function believe(q: Inquiry, run: Run, which: 0 | 1): Run {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "test" || run.tried.length < scene.need) return run;
  return enter(q, run, resolve(run, scene.believe[which]));
}

/** Place the next link of a chain. A wrong link is refused and the chain so far is kept. */
export function link(q: Inquiry, run: Run, label: string): { run: Run; wrong: boolean } {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "chain") return { run, wrong: false };
  if (scene.links[run.tried.length] !== label) return { run, wrong: true };
  const tried = [...run.tried, label];
  if (tried.length < scene.links.length) return { run: { ...run, tried }, wrong: false };
  return { run: enter(q, { ...run, tried }, resolve(run, scene.next)), wrong: false };
}

/** Lay the tokens on the plates; the heaviest plate decides, and a tie has its own way on. */
export function weigh(q: Inquiry, run: Run, counts: Record<string, number>): Run {
  const scene = q.scenes[run.scene];
  if (scene.kind !== "weigh") return run;
  const total = scene.plates.reduce((n, p) => n + (counts[p.id] ?? 0), 0);
  if (total !== scene.tokens) return run;
  const top = Math.max(...scene.plates.map((p) => counts[p.id] ?? 0));
  const heavy = scene.plates.filter((p) => (counts[p.id] ?? 0) === top);
  const marks = scene.plates.filter((p) => counts[p.id]).map((p) => `weighed:${p.id}`);
  return enter(q, give(run, marks), heavy.length === 1 ? heavy[0].to : scene.even);
}

/** A name as it reads inside a sentence: "The fisherman" loses its capital, "Rayhan" keeps his. */
export const inSentence = (name: string) => (/^(Ja'far|Rayhan)/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));

/** Fill in who was named and on what. */
export function fill(q: Inquiry, run: Run, text: string) {
  const who = run.named ? (q.people[run.named]?.name ?? "") : "";
  const proof = run.proof ? q.things[run.proof].name : "";
  return text.replace(/\{Named\}/g, who).replace(/\{named\}/g, inSentence(who)).replace(/\{proof\}/g, inSentence(proof));
}

/** Every scene a scene can lead to, for checking the graph. */
export function waysOut(q: Inquiry, id: string): string[] {
  const scene = q.scenes[id];
  const all = (n?: Next) => (!n ? [] : typeof n === "string" ? [n] : n.map((x) => x.to));
  switch (scene.kind) {
    case "frames":
      return [...all(scene.next), ...(scene.options ?? []).flatMap((o) => all(o.to))];
    case "search":
      return [...all(scene.next), ...all(scene.out), ...scene.spots.flatMap((s) => all(s.to))];
    case "chain":
      return all(scene.next);
    case "town":
      return [
        ...all(scene.out),
        ...q.replies.flatMap((r) => (r.to ? [r.to] : [])),
        ...scene.places.flatMap((p) => (q.places[p].court ? [q.places[p].court!.to] : [])),
      ];
    case "test":
      return [...all(scene.believe[0]), ...all(scene.believe[1])];
    case "weigh":
      return [...scene.plates.map((p) => p.to), scene.even];
  }
}
