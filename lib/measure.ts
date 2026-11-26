import type { Story } from "./types";

export interface Measure {
  id: string;
  title: string;
  woven: boolean;
  scenes: number;
  pages: number;
  endings: number;
  /** Scenes that are not endings. */
  goOn: number;
  /** Scenes with more than one written way on. */
  asking: number;
  /** Scenes more than one choice leads into. */
  meeting: number;
  readings: number;
  shortest: number;
  longest: number;
  /** By position in the book, first scene to last: the share of scenes there that ask. */
  profile: number[];
}

/** Count what a reader can actually do in a story, on the choices that are written. */
export function measure(story: Story): Measure | null {
  const nodes = story.nodes;
  const root = story.rootId ? nodes[story.rootId] : undefined;
  if (!root) return null;
  const waysOn = (id: string) => nodes[id].choices.filter((c) => c.childId && nodes[c.childId]).map((c) => c.childId!);

  // [shortest, longest, how many] readings from a scene to an end; branches may merge.
  const runs = new Map<string, [number, number, number]>();
  const walk = (id: string): [number, number, number] => {
    const known = runs.get(id);
    if (known) return known;
    let run: [number, number, number] | null = null;
    for (const next of waysOn(id)) {
      const [lo, hi, n] = walk(next);
      run = run ? [Math.min(run[0], lo + 1), Math.max(run[1], hi + 1), run[2] + n] : [lo + 1, hi + 1, n];
    }
    run ??= [1, 1, 1];
    runs.set(id, run);
    return run;
  };
  const [shortest, longest, readings] = walk(root.id);

  const all = Object.values(nodes).filter((n) => runs.has(n.id));
  const into = new Map<string, number>();
  for (const n of all) for (const next of waysOn(n.id)) into.set(next, (into.get(next) ?? 0) + 1);

  const maxDepth = Math.max(...all.map((n) => n.depth));
  const SLOTS = 24;
  const slots = Array.from({ length: SLOTS }, () => ({ on: 0, asking: 0 }));
  let asking = 0;
  let goOn = 0;
  for (const n of all) {
    const ways = waysOn(n.id).length;
    if (!ways) continue;
    goOn++;
    if (ways > 1) asking++;
    const slot = slots[Math.min(SLOTS - 1, Math.floor((n.depth / Math.max(maxDepth, 1)) * SLOTS))];
    slot.on++;
    if (ways > 1) slot.asking++;
  }

  return {
    id: story.id,
    title: story.title,
    woven: !!story.weave,
    scenes: all.length,
    pages: all.reduce((sum, n) => sum + (n.pages?.length ?? 1), 0),
    endings: all.length - goOn,
    goOn,
    asking,
    meeting: [...into.values()].filter((w) => w > 1).length,
    readings,
    shortest,
    longest,
    profile: slots.map((s) => (s.on ? s.asking / s.on : -1)),
  };
}
