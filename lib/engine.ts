import { randomBytes } from "node:crypto";
import { chatJson } from "./llm";
import { chunk } from "./scrape";
import { readSource, readStory, singleFlight, updateStory } from "./store";
import type { Bible, Choice, Page, Player, Story, StoryNode, Strand } from "./types";

const CHUNK_CHARS = 12_000;
export const MAX_CHUNKS = 12;
export const MAX_SOURCE_CHARS = CHUNK_CHARS * MAX_CHUNKS;
/** A reader may stay away from the source this many nodes before the branch ends. */
const MAX_DRIFT = 3;

const newId = (prefix: string) => `${prefix}-${randomBytes(5).toString("hex")}`;
const str = { type: "string" } as const;

function obj(properties: Record<string, unknown>) {
  return {
    type: "object",
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  };
}

// ---------------------------------------------------------------- analysis

interface ChunkNotes {
  events: string[];
  characters: { name: string; appearance: string; role: string }[];
  setting: string;
}

async function readChunk(text: string, index: number, total: number): Promise<ChunkNotes> {
  // A short source is often a dense summary, so take more events from it.
  const wanted = total === 1 ? "12 to 16" : total === 2 ? "6 to 9" : "3 to 6";
  return chatJson<ChunkNotes>({
    name: "chunk_notes",
    temperature: 0.2,
    maxTokens: 1500,
    system:
      "You are a story editor taking notes on one part of a longer story. Report only what this text says. Reply with JSON.",
    user: `Part ${index + 1} of ${total}.

List the ${wanted} events in this part that move the plot, in order, one sentence each, naming who does what.
List the characters who act in this part, by the names the text uses. If the story is told by an unnamed "I", call that character "the narrator"; never use the author's name. For each give their role in the story and their physical appearance (age, build, hair, clothing); if the text does not describe them, infer a plausible look from the period and setting.
Describe the setting in one sentence.

TEXT:
${text}`,
    schema: obj({
      events: { type: "array", items: str },
      characters: {
        type: "array",
        items: obj({ name: str, role: str, appearance: str }),
      },
      setting: str,
    }),
  });
}

interface BibleDraft {
  title: string;
  logline: string;
  setting: string;
  tone: string;
  period: string;
  players: Player[];
  beats: string[];
}

async function writeBible(notes: ChunkNotes[], sourceTitle: string): Promise<BibleDraft> {
  const events = notes.flatMap((n) => n.events).filter((e) => e.trim());
  const cast = new Map<string, string>();
  for (const n of notes) {
    for (const c of n.characters) {
      const key = c.name.trim();
      if (key && !cast.has(key)) cast.set(key, `${key} (${c.role}): ${c.appearance}`);
    }
  }
  const settings = [...new Set(notes.map((n) => n.setting))].slice(0, 6);

  // Deal the events into contiguous groups, one per beat, so the beats are
  // guaranteed to span the whole story instead of trailing off part-way.
  const perBeat = events.length > 20 ? 3 : 2;
  const count = Math.max(Math.min(events.length, 5), Math.min(10, Math.round(events.length / perBeat)));
  const groups = Array.from({ length: count }, (_, g) =>
    events.slice(Math.floor((g * events.length) / count), Math.floor(((g + 1) * events.length) / count)),
  );

  return chatJson<BibleDraft>({
    name: "story_bible",
    temperature: 0.3,
    maxTokens: 1800,
    system:
      "You are a story editor preparing a story for adaptation into an interactive, branching retelling. Reply with JSON.",
    user: `Source: "${sourceTitle}"

THE PLOT, SPLIT INTO ${count} STAGES IN ORDER:
${groups.map((g, i) => `Stage ${i + 1}:\n${g.map((e) => `  - ${e}`).join("\n")}`).join("\n")}

CHARACTERS SEEN:
${[...cast.values()].slice(0, 30).join("\n")}

SETTINGS SEEN:
${settings.join("\n")}

Write the story bible:
- title: the story's title.
- logline: one sentence.
- setting: time and place, one or two sentences.
- tone: a few words.
- period: at most 12 words that tell an illustrator the era and what people wore and carried, so that no picture drifts into the wrong century, for example "Victorian England 1890s, gas lamps, top hats, long dresses". Name the era and the two or three most recognisable items of dress or equipment. No names of people.
- players: the 2 to 6 characters who matter most, protagonist first. Use the names above. "role" is a plain label such as protagonist, husband, rival. "visual" is a specific physical description an illustrator could draw from without knowing the name: age, build, hair, face, clothing. "summary" is what they want.
- beats: exactly ${count} beats, one per stage, in the same order. Each beat is one or two sentences stating what concretely happens in that stage: who does or decides what, and what changes. Build each beat around a decision the protagonist makes there, because the reader will be offered that decision. One decision per beat: if a stage holds two, make the later one the decision and tell the earlier one as something that happened, with its result. Write events, not commentary ("she tears the letter up", not "she reflects on her feelings"). The last beat is how the story ends.`,
    schema: obj({
      title: str,
      logline: str,
      setting: str,
      tone: str,
      period: str,
      players: {
        type: "array",
        items: obj({ name: str, role: str, visual: str, summary: str }),
      },
      beats: { type: "array", items: str },
    }),
  });
}

/** Read the saved source text, build the bible, and write the opening node. */
export async function buildStory(id: string) {
  const progress = (text: string) =>
    updateStory(id, (s) => {
      s.status = "working";
      s.progress = text;
      delete s.error;
    });

  try {
    const source = await readSource(id);
    if (!source) throw new Error("source text is missing");
    const story = await readStory(id);
    if (!story) return;

    const parts = chunk(source, CHUNK_CHARS).slice(0, MAX_CHUNKS);
    await progress(`Reading ${parts.length} part${parts.length > 1 ? "s" : ""}`);

    const notes: ChunkNotes[] = new Array(parts.length);
    let done = 0;
    let cursor = 0;
    const worker = async () => {
      while (cursor < parts.length) {
        const i = cursor++;
        notes[i] = await readChunk(parts[i], i, parts.length);
        await progress(`Read part ${++done} of ${parts.length}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, parts.length) }, worker));

    await progress("Mapping the plot and the cast");
    const draft = await writeBible(notes, story.source.title);
    const beats = draft.beats.map((b) => b.trim()).filter(Boolean).slice(0, 12);
    if (beats.length < 3) throw new Error("could not find enough plot in that text to branch");

    const bible: Bible = {
      setting: draft.setting,
      tone: draft.tone,
      period: draft.period?.trim().slice(0, 160) || undefined,
      players: draft.players.slice(0, 6),
      beats: beats.map((summary, i) => ({ id: `beat-${i + 1}`, summary })),
    };
    await updateStory(id, (s) => {
      // Trust the scraped or typed title; only fall back to the model's guess.
      if (!s.title || s.title === "Untitled story") s.title = draft.title || s.title;
      s.logline = draft.logline;
      s.bible = bible;
      s.nodes = {};
      delete s.rootId;
      s.progress = "Writing the opening";
    });

    if (story.weave) {
      await progress("Planning where the story can turn");
      const strands = await planStrands(story.title, bible);
      await updateStory(id, (s) => {
        s.bible!.strands = strands;
        s.progress = "Writing the opening";
      });
    }
    const fresh = (await readStory(id))!;
    const root = fresh.weave ? await writeWoven(fresh, null, null) : await writeNode(fresh, null, null);
    await updateStory(id, (s) => {
      s.nodes[root.id] = root;
      s.rootId = root.id;
      s.status = "ready";
      s.progress = "";
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await updateStory(id, (s) => {
      s.status = "error";
      s.error = message;
      s.progress = "";
    }).catch(() => {});
  }
}

// ---------------------------------------------------------------- branching

interface PageDraft {
  text: string;
  image_prompt: string;
}

interface NodeDraft {
  title: string;
  pages: PageDraft[];
  summary: string;
  changes: string[];
  rejoin: boolean;
  canon_choice: string;
  other_choices: string[];
}

/**
 * Most of the book is story: a scene runs over this many pages and only the
 * last one asks anything, so four pages in five are simply read.
 */
const pageCount = (opening: boolean) => (opening ? 6 : 5);

const VOICE =
  "Write in present tense, third person, in plain concrete prose: what people do and say, what is seen and heard. Never address the reader, never list options inside the text, never summarise the plot ahead.";

/** A documentary is narration over pictures: it tells and explains instead of staging. */
const NARRATION =
  "Write as the narrator of a history documentary: past tense, third person, plain declarative sentences that say what happened and who did it, with the place and the date where they matter. Where it helps, add one fact of the period that explains the moment: what a rank meant, how far a march was, what a law said, how many men stood in the line. Use real names, places and numbers and keep to the record wherever the story follows what really happened; where it leaves the record, narrate what follows just as plainly and invent no quotations. No dialogue beyond a short spoken line now and then. Never address the reader, never list options inside the text, never summarise the plot ahead.";

const voiceOf = (story: Story) => (story.narration === "history" ? NARRATION : VOICE);

const pageRules = (count: number, story?: Story) =>
  story?.format === "documentary"
    ? `The scene is told over exactly ${count} frames, like a film in stills. Each frame is one full-width picture with its narration set as a caption along the bottom. The reader moves from frame to frame and decides nothing until the end of the last one. A frame is a "page" in your reply.
- A caption is short: 20 to 38 words, one or two sentences, a single paragraph. Each frame carries one step of the scene: one event, one fact, one thing seen.
- The frames before the last set the moment up: where and when it is, who is there, what is at stake, and the facts the reader needs to weigh the decision that is coming.
- Every frame says something new. None repeats another, pads, or stalls.
- The last frame brings the scene to its moment and stops there. Keep it under 30 words.
- Each frame's "image_prompt" is one sentence describing one wide picture of that frame's single key moment. One moment only, never a sequence. Say who is visible by their current physical appearance and clothing (including any change in their look in this reading), never by name; what they are doing; where; the weather and the time of day; and the camera framing. Prefer wide shots of places, armies and rooms, with figures small or in silhouette against the light; use a close shot only on one face or one pair of hands at a decision. Do not frame two frames of one scene the same way. No dialogue, no text, no maps.`
    : `The scene is told over exactly ${count} pages of an illustrated book. The reader turns the pages and decides nothing until the end of the last one.
- A page holds little, as in a picture book: 30 to 50 words, two to four sentences, in one paragraph or two short ones (separate paragraphs with a blank line). Each page has one picture and carries one small step of the scene: one action, one exchange, one thing noticed.
- The pages before the last set the scene up: the place and the hour, the things in the room, what people say to each other, the small actions that show what the protagonist wants and what stands in the way. Let the reader live there for a while.
- Every page shows something new. None repeats another, pads, or stalls; setting up is done with events, objects and talk, not with description of feelings.
- The last page brings the scene to its moment and stops there. Keep it under 40 words.
- Each page's "image_prompt" is one sentence describing one illustration of that page's single key moment. One moment only, never a sequence. Say who is visible by their current physical appearance and clothing (including any change in their look in this reading), never by name; what they are doing; where; the time of day; and the camera framing. Use a wide shot when the place is new, a close shot on a face or hands at a decision, and do not frame two pages of one scene the same way. No dialogue, no text.`;

const pageSchema = { type: "array", items: obj({ text: str, image_prompt: str }) };

function cleanPages(drafts: PageDraft[] | undefined): Page[] {
  const pages = (drafts ?? [])
    .map((p) => ({ text: (p.text ?? "").trim().replace(/\n{3,}/g, "\n\n"), imagePrompt: (p.image_prompt ?? "").trim() }))
    .filter((p) => p.text)
    .slice(0, 8);
  if (!pages.length) throw new Error("the model wrote no pages for this scene");
  return pages;
}

function pathTo(story: Story, node: StoryNode | null): StoryNode[] {
  const path: StoryNode[] = [];
  for (let n = node; n; n = n.parentId ? story.nodes[n.parentId] : null) path.unshift(n);
  return path;
}

async function writeNode(story: Story, parent: StoryNode | null, choice: Choice | null): Promise<StoryNode> {
  const bible = story.bible!;
  const last = bible.beats.length - 1;

  // Where this node sits relative to the source story.
  let beat: number | null;
  let drift: number;
  if (!parent || !choice) {
    beat = 0;
    drift = 0;
  } else if (choice.kind === "canon" && parent.nextBeat !== null) {
    beat = parent.nextBeat;
    drift = 0;
  } else {
    beat = null;
    drift = parent.drift + 1;
  }
  const upcoming = beat !== null ? beat + 1 : (parent?.nextBeat ?? null);
  const hasUpcoming = upcoming !== null && upcoming <= last;
  const ending = beat !== null ? beat === last : drift >= MAX_DRIFT || !hasUpcoming;

  const path = pathTo(story, parent);
  const soFar = path.length
    ? path.map((n, i) => `${i + 1}. ${n.via ? `[chose: ${n.via}] ` : ""}${n.summary}`).join("\n")
    : "(nothing yet, this is the opening)";
  // State carried down this path: what earlier choices changed for good.
  const changed = path.flatMap((n) => n.changes ?? []);
  const leftOriginal = path.some((n) => n.beat === null);

  let task: string;
  if (beat !== null) {
    task = `Play out this beat of the original story as the next scene:\n"${bible.beats[beat].summary}"`;
    if (choice) task += `\nThe reader chose: "${choice.label}". Open the first page by showing that choice carried out.`;
    else task += `\nThis is the opening of the book. Use the first pages to bring the reader into the place and introduce the protagonist before anything is asked of them.`;
    if (leftOriginal || changed.length) {
      task += `\nThis reading has already departed from the original. Play the beat as it would happen now: keep everything listed under WHAT THIS READING HAS CHANGED true, and let at least one of those changes show in the scene. Do not reset to the original.`;
    }
  } else {
    task = `The reader chose: "${choice!.label}". This is NOT what happens in the original story. Open the first page by showing that choice carried out, then write its consequence as a new scene the original never had. The protagonist stays in character and the world keeps its rules, but something must be different because of this choice, and the reader must be able to see it.`;
  }

  if (ending) {
    task +=
      beat !== null
        ? "\nThis is the final scene of the story. Bring it to its ending, coloured by anything this reading changed."
        : "\nThis is the final scene of this branch. Give it a complete ending that pays off the choices made on this path: it should feel earned by them, and it must differ from the original ending. It is not a punishment or a failure state. An ending can be sad or costly, but it is a valid outcome of what the reader valued.";
  } else {
    task += `\n\nEnd the last page on a dilemma: a moment where the protagonist must decide, and where the scene itself has shown enough for the reader to guess what each option would mean.`;
    if (hasUpcoming) {
      task += `\nIn the original story, what comes next is: "${bible.beats[upcoming!].summary}"`;
      if (beat === null) {
        task += `\nSet "rejoin" to true only if your scene leaves things where that original event could still happen next.`;
      }
      task += `\n"canon_choice" is the decision the protagonist makes that leads into that original event. State only the action, not what comes of it.`;
    }
    task += `\n"other_choices" are 2 different decisions the protagonist could make instead, each a real departure that would send the story somewhere the original never went.
Rules for every choice:
- A short command of at most 10 words that starts with a verb and leaves out the protagonist's name, for example "Sell the watch" or "Follow the stranger into the fog".
- A decisive, irreversible act. Looking around, feeling, thinking, waiting and hesitating are not choices.
- The options pull toward different values (duty or desire, safety or truth, pride or love), so that reasonable readers would disagree. No option is the obviously right or obviously foolish one.
- Something this protagonist could plausibly do, set up by what the scene showed.
- Similar in length and tone, so none stands out as the "real" one.`;
  }

  const draft = await chatJson<NodeDraft>({
    name: "story_node",
    temperature: 0.85,
    maxTokens: 3000,
    system: `You narrate an interactive retelling of a story as an illustrated book, one scene at a time. The reader steers the protagonist, but most of the book is story.
${voiceOf(story)}
${pageRules(pageCount(!parent), story)}
Reply with JSON:
- "title": a title for the scene of 3 or 4 words, naming what happens in it.
- "pages": the pages, in order.
- "summary": one sentence saying what happened in the whole scene, for continuity notes.
- "changes": 0 to 2 short facts that are now lastingly different because of this scene and that later scenes must respect (an object sold or lost, a secret told, a trust broken, a change in how someone looks). Empty when nothing lasting changed.
- "rejoin", "canon_choice", "other_choices": as instructed. Use false, "" and [] when not asked for them.`,
    user: `STORY: ${story.title}
SETTING: ${bible.setting}
TONE: ${bible.tone}

CHARACTERS:
${bible.players.map((p) => `- ${p.name} (${p.role}). Looks: ${p.visual}. Wants: ${p.summary}`).join("\n")}

THE ORIGINAL PLOT:
${bible.beats.map((b, i) => `${i + 1}. ${b.summary}`).join("\n")}

WHAT HAS HAPPENED IN THIS READING:
${soFar}

WHAT THIS READING HAS CHANGED:
${changed.length ? changed.map((c) => `- ${c}`).join("\n") : "(nothing yet)"}

YOUR TASK:
${task}`,
    schema: obj({
      title: str,
      pages: pageSchema,
      summary: str,
      changes: { type: "array", items: str },
      rejoin: { type: "boolean" },
      canon_choice: str,
      other_choices: { type: "array", items: str },
    }),
  });

  const pages = cleanPages(draft.pages);
  const text = pages.map((p) => p.text).join("\n\n");

  const choices: Choice[] = [];
  let nextBeat: number | null = null;
  if (!ending) {
    const canonOpen = hasUpcoming && (beat !== null || draft.rejoin) && draft.canon_choice.trim();
    if (canonOpen) {
      nextBeat = upcoming;
      choices.push({ id: newId("c"), label: clean(draft.canon_choice), kind: "canon" });
    } else if (hasUpcoming) {
      // Off the original path, but later beats stay reachable from deeper nodes.
      nextBeat = upcoming;
    }
    const seen = new Set(choices.map((c) => c.label.toLowerCase()));
    for (const label of draft.other_choices.map(clean)) {
      if (!label || seen.has(label.toLowerCase()) || choices.length >= 3) continue;
      seen.add(label.toLowerCase());
      choices.push({ id: newId("c"), label, kind: "diverge" });
    }
    if (!choices.some((c) => c.kind === "diverge") && choices.length < 2) {
      choices.push({ id: newId("c"), label: "Do something no one expects", kind: "diverge" });
    }
    // The original path should not always be the first button.
    if (choices.length > 1 && randomBytes(1)[0] % 2) choices.push(choices.shift()!);
  }

  return {
    id: newId("n"),
    parentId: parent?.id ?? null,
    via: choice?.label ?? null,
    depth: parent ? parent.depth + 1 : 0,
    beat,
    nextBeat,
    drift,
    title: clean(draft.title),
    text,
    pages,
    summary: draft.summary.trim() || text.slice(0, 160),
    changes: (draft.changes ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 2),
    imagePrompt: pages[pages.length - 1].imagePrompt,
    choices: ending ? [] : choices,
    ending,
    createdAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------- weaving
//
// A woven story is a graph, not a tree. The plot is cut into stages (the
// bible's beats) and runs in a few strands side by side: the original and its
// main departures. Each strand has one shared scene per stage. A choice either
// stays in the strand (next shared scene) or departs into a "turn": a scene of
// its own that shows the departure, then offers roads into the next stage of
// whichever strands it could now lead to, or an ending of its own. So paths
// part and meet again, every scene asks a real question, and the scene count
// grows with stages x strands instead of with the number of paths.

const CHOICE_RULES = `- A short command of at most 10 words that starts with a verb and leaves out the protagonist's name, for example "Sell the watch" or "Follow the stranger into the fog".
- A decisive, irreversible act. Looking around, feeling, thinking, waiting and hesitating are not choices.
- The options pull toward different values (duty or desire, safety or truth, pride or love), so that reasonable readers would disagree. No option is the obviously right or obviously foolish one.
- Something this protagonist could plausibly do, set up by what the scene showed.
- Similar in length and tone, so none stands out as the "real" one.`;

interface StrandDraft {
  name: string;
  premise: string;
  start: number;
  beats: { stage: number; happens: string }[];
}

async function planStrands(title: string, bible: Bible): Promise<Strand[]> {
  const total = bible.beats.length;
  const original: Strand = {
    id: "a",
    name: "As it was written",
    premise: "",
    start: 0,
    beats: bible.beats.map((b) => b.summary),
  };
  const latest = Math.max(2, total - 2);
  const draft = await chatJson<{ strands: StrandDraft[] }>({
    name: "story_strands",
    temperature: 0.6,
    maxTokens: 2500,
    system:
      "You are a story editor designing an interactive, branching retelling whose branches part and meet again. Reply with JSON.",
    user: `STORY: ${title}
SETTING: ${bible.setting}
TONE: ${bible.tone}

CHARACTERS:
${bible.players.map((p) => `- ${p.name} (${p.role}). Wants: ${p.summary}`).join("\n")}

THE ORIGINAL PLOT, IN ${total} STAGES:
${bible.beats.map((b, i) => `${i + 1}. ${b.summary}`).join("\n")}

The original plot is one strand of the book. Design exactly 2 more strands: two other courses the same story could take because the protagonist chose otherwise. A reader moves between strands by their choices, and readers who made different choices earlier can meet in the same scene, so:
- "name": 2 to 4 words.
- A strand changes what is at stake; it never removes it. The story's central danger, temptation or want stays alive in every strand and still has to be faced, in a different form and at a different price. A strand in which the trouble simply never happens is not a story.
- "premise": one sentence stating what is lastingly different in this strand: a standing situation (something known, lost, kept, broken, or someone gone or won over), worded so that it is true however exactly the reader got there. The two premises pull the story toward different values, and differ from each other as much as from the original. Once the premise removes a title, a marriage, a death or a possession, no later stage of that strand may use the words that depended on it.
- "start": the number of the first stage this strand has, between 2 and ${latest}. The premise must already be able to hold when that stage opens: it comes about through a different decision at stage "start" minus 1.
- "beats": one entry for every stage from "start" to ${total}, in order, each with its "stage" number. Entry k is the original stage k as it happens when the premise holds: the same hour, the same occasion and the same people coming and going as in the original stage with that number (the same night, the same morning after, the same knock at the door), with a different thing done or decided. Never run ahead of the original's clock or fall behind it, so that a reader can cross from one strand to another between any two stages. "happens" says what concretely takes place, in one or two sentences, built around a decision the protagonist makes there, and must make sense to a reader who knows only the premise and the original stages before "start". The last entry is this strand's ending: complete, earned, different from the original ending and from the other strand's, and not a punishment.`,
    schema: obj({
      strands: {
        type: "array",
        items: obj({
          name: str,
          premise: str,
          start: { type: "integer" },
          beats: { type: "array", items: obj({ stage: { type: "integer" }, happens: str }) },
        }),
      },
    }),
  });

  const strands = [original];
  for (const [i, d] of (draft.strands ?? []).slice(0, 2).entries()) {
    // Keep the stages the model numbered, and require an unbroken run to the last one.
    const byStage = new Map((d.beats ?? []).map((b) => [b.stage - 1, (b.happens ?? "").trim()]));
    let start = total;
    while (start > 1 && byStage.get(start - 1)) start--;
    if (total - start < 2 || !d.premise?.trim()) continue;
    strands.push({
      id: "bc"[i],
      name: clean(d.name) || `Another course ${i + 1}`,
      premise: d.premise.trim(),
      start,
      beats: Array.from({ length: total }, (_, k) => (k >= start ? byStage.get(k)! : "")),
    });
  }
  if (strands.length < 2) throw new Error("could not plan where this story might turn");
  return strands;
}

const strandOf = (story: Story, id: string | undefined) =>
  story.bible!.strands!.find((s) => s.id === id) ?? story.bible!.strands![0];

/** What every reader standing at `stage` of a strand has lived through, in some form. */
function certain(story: Story, strand: Strand, stage: number) {
  const beats = story.bible!.beats;
  const lines = [];
  for (let i = 0; i < stage; i++) lines.push(`${i + 1}. ${i >= strand.start ? strand.beats[i] : beats[i].summary}`);
  return lines.length ? lines.join("\n") : "(nothing yet, this is the opening)";
}

interface WovenDraft {
  title: string;
  pages: PageDraft[];
  summary: string;
  stay_choice: string;
  other_choices: string[];
  roads: { label: string; leads_to: string }[];
}

/**
 * Write one scene of a woven story: the shared scene a strand choice leads
 * into, the turn after a departure, or an ending of its own.
 */
async function writeWoven(story: Story, parent: StoryNode | null, choice: Choice | null): Promise<StoryNode> {
  const bible = story.bible!;
  const strands = bible.strands!;
  const last = bible.beats.length - 1;

  const role: "shared" | "turn" | "end" = !parent || !choice || choice.strand ? "shared" : choice.ends ? "end" : "turn";
  // A shared scene opens the next stage; a turn or an ending stays in the stage it left.
  const stage = !parent ? 0 : role === "shared" ? parent.stage! + 1 : parent.stage!;
  const strand = strandOf(story, role === "shared" ? (choice?.strand ?? "a") : parent!.strand);
  const ending = role === "end" || (role === "shared" && stage === last);
  const original = strand.id === "a";
  // Strands a reader could be in at the next stage.
  const ahead = strands.filter((s) => s.start <= stage + 1 && stage + 1 <= last);
  const mayEnd = role === "turn" && stage + 1 >= Math.ceil(bible.beats.length / 2);

  let before: string;
  let task: string;
  if (role === "shared") {
    before = certain(story, strand, stage);
    task = `Play out this stage of the story as the next scene:\n"${strand.beats[stage]}"`;
    if (!parent) {
      task += `\nThis is the opening of the book. Use the first pages to bring the reader into the place and introduce the protagonist before anything is asked of them.`;
    } else {
      task += `\nReaders reach this scene by more than one road: some came straight along this course, others turned into it from elsewhere. Each of them has just decided to do what this stage begins with, so open the first page with that being done. Rely only on what is listed as certain; do not mention particular earlier incidents beyond it, and do not explain how things came to stand as they do. Use no title, rank, marriage, death or possession that this course has removed: if the course says a crown was refused, nobody here is an emperor. Within the first two pages, say in a sentence what came of the decision that led here.`;
    }
    if (ending) {
      task += original
        ? "\nThis is the final scene of the story. Bring it to its ending."
        : "\nThis is the final scene of the story on this course. Give it a complete ending, earned by what is lastingly different here. It is not a punishment or a failure state: it can be sad or costly, but it is a valid outcome of what the reader valued.";
    } else {
      task += `\n\nEnd the last page on a dilemma: a moment where the protagonist must decide, and where the scene itself has shown enough for the reader to guess what each option would mean.
What comes next on this course is: "${strand.beats[stage + 1]}"
"stay_choice" is the decision the protagonist makes that leads into that. State only the action, not what comes of it.
"other_choices" are exactly 2 different decisions the protagonist could make instead, each a real departure this course does not take.
Rules for every choice:
${CHOICE_RULES}`;
    }
  } else {
    const turn = role === "end" ? parent! : null;
    const from = turn ? story.nodes[turn.parentId!] : parent!;
    before = `${certain(story, strand, stage)}\n${stage + 1}. ${from.summary}${turn ? `\n   Then [chose: ${turn.via}] ${turn.summary}` : ""}`;
    if (role === "turn") {
      task = `The reader chose: "${choice!.label}". This is NOT what happens next on any planned course of the story. Open the first page by showing that choice carried out, then write its consequence as a scene of its own. The protagonist stays in character and the world keeps its rules, but something must be different because of this choice, and the reader must be able to see it.

End the last page on a dilemma: a moment where the protagonist must decide which way things go from here.
"roads" are the options, 2 or 3 of them. Each is a decision that leads into the next stage of one of these courses; "leads_to" is that course's letter:
${ahead
  .map((s) => `${s.id}: ${s.premise ? `${s.premise} ` : "The story as originally written. "}Next there: "${s.beats[stage + 1]}"`)
  .join("\n")}
Offer a course only if, after your scene, everything it takes for granted is or can at once become true and its next stage could happen as written. Use each course at most once. A road must not simply take back the choice the reader just made.${
        mayEnd
          ? `\nOne road may instead have "leads_to": "end": a decision that closes the story for good here, in a last scene of its own. Offer it only if your scene has earned an ending.`
          : ""
      }
Rules for every road's "label":
${CHOICE_RULES}`;
    } else {
      task = `The reader chose: "${choice!.label}". Open the first page by showing that choice carried out. This is the final scene of the story on this path. Give it a complete ending that pays off the last two choices: it should feel earned by them, and it must differ from every planned ending:
${strands.map((s) => `- ${s.beats[last]}`).join("\n")}
It is not a punishment or a failure state. An ending can be sad or costly, but it is a valid outcome of what the reader valued.`;
    }
  }

  const draft = await chatJson<WovenDraft>({
    name: "woven_scene",
    temperature: 0.85,
    maxTokens: 3000,
    system: `You narrate an interactive retelling of a story as an illustrated book, one scene at a time. The reader steers the protagonist, but most of the book is story.
${voiceOf(story)}
${pageRules(pageCount(!parent), story)}
Reply with JSON:
- "title": a title for the scene of 3 or 4 words, naming what happens in it.
- "pages": the pages, in order.
- "summary": one sentence saying what happened in the whole scene, for continuity notes.
- "stay_choice", "other_choices", "roads": as instructed. Use "", [] and [] when not asked for them.`,
    user: `STORY: ${story.title}
SETTING: ${bible.setting}
TONE: ${bible.tone}

CHARACTERS:
${bible.players.map((p) => `- ${p.name} (${p.role}). Looks: ${p.visual}. Wants: ${p.summary}`).join("\n")}

WHAT IS CERTAIN WHEN THIS SCENE OPENS:
${strand.premise ? `What is lastingly different in this telling: ${strand.premise}\n` : ""}${before}

YOUR TASK:
${task}`,
    schema: obj({
      title: str,
      pages: pageSchema,
      summary: str,
      stay_choice: str,
      other_choices: { type: "array", items: str },
      roads: { type: "array", items: obj({ label: str, leads_to: str }) },
    }),
  });

  const pages = cleanPages(draft.pages);
  const text = pages.map((p) => p.text).join("\n\n");
  const choices: Choice[] = [];
  const seen = new Set<string>();
  const add = (label: string, extra: Partial<Choice>) => {
    const text = clean(label);
    if (!text || seen.has(text.toLowerCase())) return false;
    seen.add(text.toLowerCase());
    choices.push({ id: newId("c"), label: text, kind: extra.strand === "a" ? "canon" : "diverge", ...extra });
    return true;
  };
  if (!ending && role === "shared") {
    add(draft.stay_choice || "Go on", { strand: strand.id });
    for (const label of draft.other_choices ?? []) if (choices.length < 3) add(label, {});
    if (choices.length < 2) add("Do something no one expects", {});
  }
  if (role === "turn") {
    const used = new Set<string>();
    for (const road of draft.roads ?? []) {
      const to = (road.leads_to ?? "").trim().toLowerCase();
      if (used.has(to) || choices.length >= 3) continue;
      if (to === "end" ? mayEnd : ahead.some((s) => s.id === to)) {
        if (add(road.label, to === "end" ? { ends: true } : { strand: to })) used.add(to);
      }
    }
    // A turn must lead somewhere: at the least, back to the course it left.
    const stay = parent!.choices.find((c) => c.strand === parent!.strand);
    if (choices.length < 2 && stay && !used.has(stay.strand!)) add(stay.label, { strand: stay.strand });
    if (!choices.length) throw new Error("the model gave this turn no way on");
  }
  // The course that stays should not always be the first option.
  if (choices.length > 1) choices.push(...choices.splice(0, randomBytes(1)[0] % choices.length));

  return {
    id: newId("n"),
    parentId: parent?.id ?? null,
    via: choice?.label ?? null,
    depth: role === "shared" ? stage * 2 : role === "turn" ? stage * 2 + 1 : stage * 2 + 2,
    beat: role === "shared" && original ? stage : null,
    nextBeat: stage < last ? stage + 1 : null,
    drift: role === "shared" ? 0 : role === "turn" ? 1 : 2,
    stage,
    strand: strand.id,
    role,
    title: clean(draft.title),
    text,
    pages,
    summary: draft.summary.trim() || text.slice(0, 160),
    imagePrompt: pages[pages.length - 1].imagePrompt,
    choices,
    ending,
    createdAt: new Date().toISOString(),
  };
}

/** Follow a choice into a strand's next shared scene, writing it only if no reading has reached it yet. */
async function joinShared(storyId: string, parent: StoryNode, choice: Choice): Promise<StoryNode> {
  const stage = parent.stage! + 1;
  // Two choices may reach for the same scene at once: write it once, link both.
  const node = await singleFlight(`shared:${storyId}:${stage}:${choice.strand}`, async () => {
    const story = (await readStory(storyId))!;
    const found = Object.values(story.nodes).find(
      (n) => n.role === "shared" && n.stage === stage && n.strand === choice.strand,
    );
    if (found) return found;
    const written = await writeWoven(story, parent, choice);
    await updateStory(storyId, (s) => {
      s.nodes[written.id] = written;
    });
    return written;
  });
  await updateStory(storyId, (s) => {
    const c = s.nodes[parent.id].choices.find((x) => x.id === choice.id);
    if (c) c.childId = node.id;
  });
  return node;
}

function clean(label: string) {
  return label.trim().replace(/^["'\-\d.\s]+/, "").replace(/["'.]+$/, "").slice(0, 120);
}

/** Follow a choice: return the node it leads to, writing it on first visit. */
export function choose(storyId: string, nodeId: string, choiceId: string): Promise<StoryNode> {
  return singleFlight(`choose:${storyId}:${choiceId}`, async () => {
    const story = await readStory(storyId);
    if (!story || story.status !== "ready") throw new Error("story is not ready");
    const parent = story.nodes[nodeId];
    const choice = parent?.choices.find((c) => c.id === choiceId);
    if (!parent || !choice) throw new Error("no such choice");
    if (choice.childId && story.nodes[choice.childId]) return story.nodes[choice.childId];

    if (story.weave && choice.strand) return joinShared(storyId, parent, choice);
    const node = story.weave ? await writeWoven(story, parent, choice) : await writeNode(story, parent, choice);
    await updateStory(storyId, (s) => {
      s.nodes[node.id] = node;
      const c = s.nodes[nodeId].choices.find((x) => x.id === choiceId);
      if (c) c.childId = node.id;
    });
    return node;
  });
}

/**
 * Retell a scene that was written as one short passage over several pages,
 * keeping its events, its choices and its own picture (which stays with the
 * last page). Does nothing to a scene that already has pages.
 */
export function expandNode(storyId: string, nodeId: string): Promise<StoryNode> {
  return singleFlight(`expand:${storyId}:${nodeId}`, async () => {
    const story = await readStory(storyId);
    const node = story?.nodes[nodeId];
    if (!story || !node || !story.bible) throw new Error("no such scene");
    if (node.pages && node.pages.length > 1) return node;

    const bible = story.bible;
    const parent = node.parentId ? story.nodes[node.parentId] : null;
    const path = pathTo(story, parent);
    const changed = path.flatMap((n) => n.changes ?? []);
    const count = pageCount(!parent);
    const next = node.choices
      .map((c) => (c.childId ? story.nodes[c.childId] : null))
      .filter((n): n is StoryNode => !!n);

    const draft = await chatJson<{ pages: PageDraft[] }>({
      name: "scene_pages",
      temperature: 0.8,
      maxTokens: 3000,
      system: `You are retelling one scene of an interactive, illustrated book at greater length. The scene exists as a short passage; you turn it into pages.
${voiceOf(story)}
${pageRules(count, story)}
Reply with JSON: "pages", the pages in order.`,
      user: `STORY: ${story.title}
SETTING: ${bible.setting}
TONE: ${bible.tone}

CHARACTERS:
${bible.players.map((p) => `- ${p.name} (${p.role}). Looks: ${p.visual}. Wants: ${p.summary}`).join("\n")}

WHAT HAS HAPPENED IN THIS READING BEFORE THE SCENE:
${path.length ? path.map((n, i) => `${i + 1}. ${n.via ? `[chose: ${n.via}] ` : ""}${n.summary}`).join("\n") : "(nothing, this scene opens the book)"}

WHAT THIS READING HAS CHANGED SO FAR:
${changed.length ? changed.map((c) => `- ${c}`).join("\n") : "(nothing yet)"}

THE SCENE AS IT IS WRITTEN NOW:
${node.via ? `[The reader chose: "${node.via}"]\n` : ""}${node.text}

${
  node.ending
    ? "This scene is the end of the book on this path."
    : `AFTER THIS SCENE THE READER DECIDES BETWEEN:\n${node.choices.map((c) => `- ${c.label}`).join("\n")}`
}
${next.length ? `\nWHAT COMES AFTER (never show or hint at it; only do not contradict it):\n${next.map((n) => `- ${n.summary}`).join("\n")}` : ""}

YOUR TASK:
Retell this scene over ${count} pages. Everything that happens in it still happens, in the same order, and the last page stops at the same moment the scene stops now${node.ending ? "" : ", with the decision still open and none of the options taken"}. Add no new turn of plot and nothing that lasts beyond the scene; spend the extra room on setting the scene up.${
        parent
          ? node.via
            ? " The first page opens by showing the reader's choice carried out."
            : ""
          : " This is the opening of the book: use the first pages to bring the reader into the place and introduce the protagonist."
      }
The last page already has its picture: "${node.imagePrompt}". Give the earlier pages different moments and different framings from it.`,
      schema: obj({ pages: pageSchema }),
    });

    const pages = cleanPages(draft.pages);
    if (pages.length < 2) throw new Error("the model did not split the scene into pages");
    pages[pages.length - 1].imagePrompt = node.imagePrompt;
    const updated = await updateStory(storyId, (s) => {
      const n = s.nodes[nodeId];
      if (!n) return;
      n.pages = pages;
      n.text = pages.map((p) => p.text).join("\n\n");
    });
    return updated.nodes[nodeId];
  });
}

/** Give a title to every scene written before titles existed. */
export async function titleScenes(storyId: string): Promise<number> {
  const story = await readStory(storyId);
  if (!story) throw new Error("story not found");
  const untitled = Object.values(story.nodes).filter((n) => !n.title);
  const batches: StoryNode[][] = [];
  for (let i = 0; i < untitled.length; i += 40) batches.push(untitled.slice(i, i + 40));

  const titles = new Map<string, string>();
  await Promise.all(
    batches.map(async (batch) => {
      const out = await chatJson<{ titles: { id: string; title: string }[] }>({
        name: "scene_titles",
        system:
          "You title scenes of a story. Each title is 3 or 4 words naming what happens in the scene, in title case, with no final punctuation. Reply with JSON.",
        user: `STORY: ${story.title}\n\nGive one title per scene, keeping each id.\n\n${batch
          .map((n) => `${n.id}: ${n.summary}`)
          .join("\n")}`,
        schema: obj({ titles: { type: "array", items: obj({ id: str, title: str }) } }),
      });
      for (const t of out.titles) titles.set(t.id, clean(t.title));
    }),
  );
  await updateStory(storyId, (s) => {
    for (const [id, title] of titles) if (s.nodes[id] && title) s.nodes[id].title = title;
  });
  return titles.size;
}
