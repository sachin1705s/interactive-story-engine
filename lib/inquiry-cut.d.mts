import type { Inquiry } from "./inquiry";

export interface CutScene {
  id: string;
  title: string;
  summary: string;
  /** Placeholder drawing. */
  art: string;
  /** The inquiry scene this came from. */
  where: string;
  /** The page of that scene, counted from 0, and what the reader holds on arriving: enough to open the story here. */
  frame: number;
  has: string[];
  next?: string;
  choices?: { label: string; to: string }[];
}

export function filmCut(q: Inquiry): { scenes: CutScene[]; positions: number };
