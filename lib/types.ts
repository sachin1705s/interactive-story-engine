import type { Inquiry } from "./inquiry";

export type StyleId = "manga" | "anime" | "storybook" | "etching" | "painted";

/**
 * Every picture in a book is drawn from the same opening words, so the plates
 * match. Each says "illustration" plainly: without it the model drifts into
 * photographs.
 */
export const STYLES: Record<StyleId, { label: string; prompt: string }> = {
  manga: {
    label: "Manga ink",
    prompt:
      "manga panel illustration, hand-drawn, black and white, monochrome, clean ink lineart, screentone shading, high contrast, detailed background",
  },
  anime: {
    label: "Colour anime",
    prompt:
      "anime key visual illustration, hand-drawn, cel shading, clean lineart, soft colour palette, detailed background, cinematic lighting",
  },
  storybook: {
    label: "Watercolour storybook",
    prompt:
      "storybook illustration, hand-painted watercolour and ink, muted palette, textured paper, gentle lighting",
  },
  etching: {
    label: "Engraved plate",
    prompt:
      "antique book illustration, copperplate etching, engraving, fine cross-hatching, sepia ink on cream paper, monochrome, 19th century print",
  },
  painted: {
    label: "Painted history",
    prompt:
      "flat colour ink illustration, bold black outlines, gouache, muted palette",
  },
};

export interface Player {
  name: string;
  role: string;
  /** How they look, written so an image model can draw them without the name. */
  visual: string;
  summary: string;
}

export interface Beat {
  id: string;
  summary: string;
}

/**
 * One course the story can take. A woven story has a few of them side by
 * side: the original and its main departures. Scenes belong to a strand and a
 * stage, so different readings can arrive at the same scene.
 */
export interface Strand {
  id: string;
  name: string;
  /** What is lastingly different here, true however the reader got in. */
  premise: string;
  /** First stage (beat index) at which this strand exists. */
  start: number;
  /** What happens at each stage, indexed like the bible's beats; "" before `start`. */
  beats: string[];
}

export interface Bible {
  setting: string;
  tone: string;
  /**
   * A few words that place every picture in its time: the era and what people
   * wore and carried. Joined to each picture's prompt, so it stays short.
   */
  period?: string;
  players: Player[];
  /** The original story, in order. Every beat is a Storytelling Moment in NCP terms. */
  beats: Beat[];
  /** Woven stories only; the first strand is the original. */
  strands?: Strand[];
}

export interface Choice {
  id: string;
  label: string;
  /** "canon" follows the source story, "diverge" leaves it. */
  kind: "canon" | "diverge";
  childId?: string;
  /** Woven stories: the strand whose next shared scene this choice leads into. */
  strand?: string;
  /** Woven stories: this choice closes the story in a scene of its own. */
  ends?: boolean;
}

/** One page of a scene as the book shows it. */
export interface Page {
  text: string;
  imagePrompt: string;
}

export interface StoryNode {
  id: string;
  parentId: string | null;
  /** Label of the choice that led here. */
  via: string | null;
  depth: number;
  /** Index of the original beat this node plays out, or null off the original path. */
  beat: number | null;
  /** Next original beat reachable from here, or null once the source is left for good. */
  nextBeat: number | null;
  /** Consecutive nodes spent away from the source. */
  drift: number;
  /** Woven stories: the stage of the plot this scene belongs to, and its strand. */
  stage?: number;
  strand?: string;
  /** Woven stories: "shared" scenes are reached by several choices; a "turn" follows one departure. */
  role?: "shared" | "turn" | "end";
  /** Three or four words naming the scene, shown on the branch canvas. */
  title?: string;
  /** The whole scene; with pages, every page joined. */
  text: string;
  /**
   * The scene told over several book pages. The reader only decides on the
   * last one, which uses the node's own picture. Older scenes have none.
   */
  pages?: Page[];
  summary: string;
  /** Lasting facts this scene changed on its path (a sold object, a broken trust). Later scenes must honour them. */
  changes?: string[];
  imagePrompt: string;
  choices: Choice[];
  ending: boolean;
  createdAt: string;
}

export interface Story {
  id: string;
  status: "working" | "ready" | "error";
  progress: string;
  error?: string;
  title: string;
  logline: string;
  style: StyleId;
  source: { url?: string; title: string; chars: number; truncated: boolean };
  createdAt: string;
  updatedAt: string;
  bible?: Bible;
  rootId?: string;
  /** Sealed stories offer only choices that are already written. */
  sealed?: boolean;
  /** Branches merge: scenes are shared between readings instead of copied per path. */
  weave?: boolean;
  /**
   * "documentary" is told as narration over full-width pictures, one caption
   * a frame, instead of as a book. Unset is the book.
   */
  format?: "documentary" | "inquiry";
  /** An "inquiry" story has no scenes of the usual kind: the reader searches, asks and concludes. */
  inquiry?: Inquiry;
  /** "history" is told as a documentary narrator would tell real events; unset is told as fiction. */
  narration?: "history";
  /** Bumped when the pictures are thrown away to be drawn again, so browsers fetch the new ones. */
  art?: number;
  /** Set by scripts/publish.mjs: panels are static files under /panels. */
  published?: boolean;
  nodes: Record<string, StoryNode>;
}

export type StorySummary = Pick<
  Story,
  "id" | "status" | "progress" | "title" | "logline" | "style" | "createdAt" | "rootId" | "published" | "format" | "art"
> & { nodeCount: number; sourceTitle: string; /** Shelf picture for a story with no opening scene of the usual kind. */ cover?: string };
