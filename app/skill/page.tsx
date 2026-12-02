import type { Metadata } from "next";
import Link from "next/link";
import { measure, type Measure } from "@/lib/measure";
import { listStories, readStory } from "@/lib/store";
import type { Story } from "@/lib/types";

export const metadata: Metadata = {
  title: "How a story gets branched · Inkfork",
  description:
    "A field guide to Inkfork, a narrative branching engine: how a finished story is cut into decisions, strands, scenes and pages, what we measured on the live stories, what still goes wrong, and the rules as a SKILL.md for your own agent.",
};
export const dynamic = "force-dynamic";

const FILE = "/skill/branching-adaptation/SKILL.md";
const install = (home: string) => `mkdir -p ${home}/skills/branching-adaptation
curl -fsSL https://inkfork-eta.vercel.app${FILE} \\
  -o ${home}/skills/branching-adaptation/SKILL.md`;

/** The stories the prose quotes from. */
const PAW = "s-bccb17545731";
const NAPOLEON = "s-00dffed8c19a";
const METAMORPHOSIS = "s-a4633d3d0e11";

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const count = (n: number) => n.toLocaleString("en-GB");

// ------------------------------------------------------------------ figures

type Dot = { x: number; y: number; end?: boolean; turn?: boolean };
type Shape = { dots: Dot[]; lines: [Dot, Dot][] };

/** Every option written at every level: three, nine, twenty-seven. */
function fullTree(): Shape {
  const dots: Dot[] = [];
  const lines: [Dot, Dot][] = [];
  let level: Dot[] = [{ x: 14, y: 90 }];
  dots.push(level[0]);
  for (let d = 1; d <= 3; d++) {
    const next: Dot[] = [];
    const n = 3 ** d;
    level.forEach((parent, i) => {
      for (let k = 0; k < 3; k++) {
        const dot = { x: 14 + d * 62, y: 8 + ((i * 3 + k + 0.5) * 164) / n };
        next.push(dot);
        dots.push(dot);
        lines.push([parent, dot]);
      }
    });
    level = next;
  }
  return { dots, lines };
}

/** Two levels in full, then one line from each open choice to an ending. */
function closedTree(): Shape {
  const dots: Dot[] = [];
  const lines: [Dot, Dot][] = [];
  const root = { x: 14, y: 90 };
  dots.push(root);
  for (let i = 0; i < 3; i++) {
    const a = { x: 48, y: 30 + i * 60 };
    dots.push(a);
    lines.push([root, a]);
    for (let k = 0; k < 3; k++) {
      let from: Dot = a;
      const y = 12 + (i * 3 + k) * 19.5;
      const length = 3 + ((i * 5 + k * 3) % 4);
      for (let step = 0; step < length; step++) {
        const dot: Dot = { x: 82 + step * 22, y, end: step === length - 1 };
        dots.push(dot);
        lines.push([from, dot]);
        from = dot;
      }
    }
  }
  return { dots, lines };
}

/** Three strands, one shared scene per stage, turns between them. */
function weave(): Shape {
  const dots: Dot[] = [];
  const lines: [Dot, Dot][] = [];
  const stages = 6;
  const starts = [0, 1, 2];
  const at = (strand: number, stage: number): Dot => ({ x: 14 + stage * 37, y: 38 + strand * 52 });
  const shared = starts.map((start, strand) =>
    Array.from({ length: stages }, (_, stage) => (stage >= start ? at(strand, stage) : null)),
  );
  shared.forEach((row, strand) =>
    row.forEach((dot, stage) => {
      if (!dot) return;
      dot.end = stage === stages - 1;
      dots.push(dot);
      const next = row[stage + 1];
      if (!next) return;
      lines.push([dot, next]);
      // Two departures from every shared scene, each a turn with roads into other strands.
      for (const side of [-1, 1]) {
        const turn: Dot = { x: dot.x + 18.5, y: dot.y + side * 17, turn: true };
        dots.push(turn);
        lines.push([dot, turn]);
        const other = shared[(strand + (side < 0 ? 2 : 1) + (stage % 2)) % 3][stage + 1];
        lines.push([turn, next]);
        if (other && other !== next) lines.push([turn, other]);
      }
    }),
  );
  return { dots, lines };
}

function Figure({ shape, label }: { shape: Shape; label: string }) {
  return (
    <svg viewBox="0 0 230 180" role="img" aria-label={label}>
      {shape.lines.map(([a, b], i) => (
        <path
          key={i}
          d={`M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`}
          className="fig-line"
        />
      ))}
      {shape.dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.turn ? 2.2 : 3.2} className={d.end ? "fig-end" : d.turn ? "fig-turn" : "fig-dot"} />
      ))}
    </svg>
  );
}

/** The engine's steps in order; the numbers are the ones in lib/engine.ts and modal/image_gen.py. */
const STEPS: [string, string, string][] = [
  ["Source text", "cut into parts of", "12,000 characters"],
  ["Notes per part", "events, characters,", "the setting"],
  ["Story bible", "cast, 5 to 10 beats,", "a period line"],
  ["Strands", "the original and", "2 other courses"],
  ["Scenes", "shared, turn", "or ending"],
  ["Pages", "5 a scene,", "6 for the opening"],
  ["Pictures", "one per page,", "6 steps on a T4 GPU"],
  ["Seal and check", "drop unwritten choices,", "walk the graph"],
];

function Pipeline() {
  const W = 194;
  const H = 88;
  const gap = (860 - 16 - 4 * W) / 3;
  const place = (i: number) => ({ x: 8 + (i % 4) * (W + gap), y: i < 4 ? 8 : 140 });
  return (
    <svg
      viewBox="0 0 860 236"
      role="img"
      aria-label="The pipeline: source text, notes per part, story bible, strands, scenes, pages, pictures, seal and check"
    >
      <defs>
        <marker id="dg-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0.5 L7.5,4 L0,7.5 z" className="dg-head" />
        </marker>
      </defs>
      {STEPS.map((_, i) => {
        if (i === STEPS.length - 1) return null;
        const a = place(i);
        const b = place(i + 1);
        const d =
          i === 3
            ? `M${a.x + W / 2},${a.y + H + 3} V118 H${b.x + W / 2} V${b.y - 4}`
            : `M${a.x + W + 3},${a.y + H / 2} H${b.x - 4}`;
        return <path key={i} d={d} className="dg-flow" markerEnd="url(#dg-arrow)" />;
      })}
      {STEPS.map(([title, one, two], i) => {
        const { x, y } = place(i);
        return (
          <g key={title}>
            <rect x={x} y={y} width={W} height={H} rx="12" className="dg-box" />
            <text x={x + 14} y={y + 22} className="dg-tag">
              {i + 1}
            </text>
            <text x={x + 14} y={y + 43} className="dg-title">
              {title}
            </text>
            <text x={x + 14} y={y + 61} className="dg-sub">
              {one}
            </text>
            <text x={x + 14} y={y + 76} className="dg-sub">
              {two}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** One real fork of The Monkey's Paw: scene n-8f0266c4c2, its two turns and the scenes they lead into. */
function Fork() {
  const scene = (x: number, y: number, w: number, h: number, tag: string, title: string, turn = false) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx="12" className={turn ? "dg-box dg-turn" : "dg-box"} />
      <text x={x + 14} y={y + 22} className="dg-tag">
        {tag}
      </text>
      <text x={x + 14} y={y + 44} className="dg-scene">
        {title}
      </text>
    </>
  );
  const option = (x: number, y: number, n: number, label: string) => (
    <>
      <text x={x + 14} y={y} className="dg-n">
        {n}
      </text>
      <text x={x + 30} y={y} className="dg-opt">
        {label}
      </text>
    </>
  );
  return (
    <svg
      viewBox="0 0 860 384"
      role="img"
      aria-label="A fork in The Monkey's Paw. The shared scene The Paw Into the Fire has three options. Keep the paw leads straight to the next shared scene of the original strand. The other two lead to turns, and each turn has one road into the original strand and one into the strand Ashes Without Magic."
    >
      <defs>
        <marker id="fk-a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0.5 L7.5,4 L0,7.5 z" className="fk-head-a" />
        </marker>
        <marker id="fk-b" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0.5 L7.5,4 L0,7.5 z" className="fk-head-b" />
        </marker>
        <marker id="fk-t" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0.5 L7.5,4 L0,7.5 z" className="fk-head-t" />
        </marker>
      </defs>

      {/* shared scene to its turns, and its own strand's next scene */}
      <path d="M256,176 C282,176 272,66 296,66" className="fk fk-t" markerEnd="url(#fk-t)" />
      <path d="M256,196 C278,196 276,206 296,206" className="fk fk-t" markerEnd="url(#fk-t)" />
      <path d="M256,216 C290,216 276,336 330,336 L618,336" className="fk fk-a" markerEnd="url(#fk-a)" />
      {/* roads out of the turns */}
      <path d="M574,84 C598,84 598,62 618,62" className="fk fk-b" markerEnd="url(#fk-b)" />
      <path d="M574,102 C612,102 588,318 618,324" className="fk fk-a" markerEnd="url(#fk-a)" />
      <path d="M574,224 C612,224 590,80 618,74" className="fk fk-b" markerEnd="url(#fk-b)" />
      <path d="M574,242 C600,242 594,346 618,348" className="fk fk-a" markerEnd="url(#fk-a)" />

      {scene(8, 106, 248, 128, "Shared scene · stage 2", "The Paw Into the Fire")}
      {option(8, 180, 1, "Let the paw burn and thank Morris")}
      {option(8, 200, 2, "Give the paw back and send Morris away")}
      {option(8, 220, 3, "Keep the paw despite Morris’s warning")}

      {scene(300, 20, 270, 100, "Turn", "The Paw Burns Away", true)}
      {option(300, 88, 1, "Stake the savings on Herbert’s share offer")}
      {option(300, 106, 2, "Keep the paw despite Morris’s warning")}

      {scene(300, 160, 270, 100, "Turn", "The Paw Handed Back", true)}
      {option(300, 228, 1, "Tell Morris to burn it, then bid him goodnight")}
      {option(300, 246, 2, "Pay Morris a few coins and keep the paw")}

      {scene(622, 30, 230, 76, "Shared scene · stage 3", "The Paw Left Burning")}
      <text x={636} y={94} className="dg-sub">
        strand: Ashes Without Magic
      </text>
      {scene(622, 298, 230, 76, "Shared scene · stage 3", "Two Hundred Pounds Wished")}
      <text x={636} y={362} className="dg-sub">
        strand: as it was written
      </text>
    </svg>
  );
}

function Shot({ src, alt, children }: { src: string; alt: string; children: React.ReactNode }) {
  return (
    <figure className="shot">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/skill/shots/${src}`} alt={alt} width={1600} height={900} loading="lazy" />
      <figcaption>{children}</figcaption>
    </figure>
  );
}

// --------------------------------------------------------------------- page

export default async function SkillPage() {
  const stories = new Map<string, Story>();
  const books: Measure[] = [];
  for (const summary of await listStories().catch(() => [])) {
    const story = summary.status === "ready" ? await readStory(summary.id).catch(() => null) : null;
    if (!story) continue;
    stories.set(story.id, story);
    const m = measure(story);
    if (m && m.scenes >= 20) books.push(m);
  }
  books.sort((a, b) => Number(a.woven) - Number(b.woven) || b.scenes - a.scenes);
  const trees = books.filter((b) => !b.woven);
  const woven = books.filter((b) => b.woven);
  const shares = trees.map((b) => pct(b.asking, b.goOn));

  const paw = stories.get(PAW);
  const strands = paw?.bible?.strands ?? [];
  const period = stories.get(NAPOLEON)?.bible?.period;
  // Stage 6 of The Monkey's Paw (the visitor from the firm), as each strand plans it.
  const STAGE = 5;
  const sameHour = strands.filter((s) => s.start <= STAGE && s.beats[STAGE]);

  return (
    <div className="wrap">
      <header className="nav bar">
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
          inkfork
        </Link>
        <h1>Field guide</h1>
        <nav className="links" aria-label="Primary">
          <Link href="/#stories">Stories</Link>
        </nav>
      </header>

      <main className="skill note">
        <div className="eyebrow">
          <span className="sq" style={{ background: "var(--pink)" }} />
          <span className="label">Field guide · narrative branching engine</span>
        </div>
        <h2>
          How a finished story becomes one you can <em>steer</em>.
        </h2>
        <p className="lede first">
          Inkfork is a narrative branching engine. You give it a finished, linear story (a short story, a
          chapter, a plot summary) and it gives back an illustrated book in which you decide what the
          protagonist does next.
        </p>
        <p className="lede">
          This page explains how it works: what branching is, why the obvious way of doing it fails, how the
          engine cuts a plot into decisions, and what we measured on the stories on the shelf. The rules are
          also packed into one skill file you can hand to your own agent.
        </p>

        <section>
          <span className="label">Part 1 · The engine</span>
          <h3>What the engine does, end to end</h3>
          <p>
            The engine is a pipeline: a fixed chain of steps, each feeding the next. No single step is
            clever. The order does the work.
          </p>
          <figure className="diagram">
            <div className="scroll">
              <Pipeline />
            </div>
            <figcaption>
              <b>Fig. 1</b> The eight steps. Step 4 only runs for a woven story, which Part 2 explains.
              <span className="dg-hint"> Scroll sideways to see all of it.</span>
            </figcaption>
          </figure>
          <p>
            It starts by cutting the source into parts of 12,000 characters, twelve parts at most, and taking
            notes on each one: the events that move the plot, who acts in them and what they look like, and
            where it happens. The Monkey&rsquo;s Paw is 21,964 characters long, so it was read in two parts.
          </p>
          <p>
            The notes become a story bible, the reference sheet every later step reads from. It holds the
            cast, each with a description an illustrator could draw from without knowing the name. It holds
            five to ten beats (a beat is one stage of the plot, stated as an event). And it holds a period
            line of at most twelve words that pins every picture to an era.
            {period && ` Napoleon’s reads: “${period}”.`}
          </p>
          <p>
            From there the engine plans strands (other courses the same story could take), writes scenes,
            tells each scene over a handful of pages and draws one picture per page. The text is written by
            the Claude CLI running locally, or by Claude or OpenAI through an API key. The pictures come from DreamShaper 8 LCM, a Stable Diffusion 1.5
            model of about 1 billion parameters, on a Modal T4 GPU at 6 denoising steps. Last, the story is
            sealed, which means any choice that was never written is removed, and a script walks the graph
            looking for scenes nothing reaches, choices that lead nowhere and scenes that stall.
          </p>
        </section>

        <section>
          <span className="label">Part 2 · Branching</span>
          <h3>The problem: a tree cannot afford its own choices</h3>
          <p>
            The plain way to branch a story is a tree. Each choice leads to a scene nobody else reaches. With
            three options a scene that is 3 scenes after the first choice, then 9, then 27. Thirteen choices
            deep it is 1,594,323. Every one of them has to be written and, here, drawn five times over, once
            per page.
          </p>
          <p>
            So trees get finished by a shortcut. You write the first levels in full, then follow one option
            per scene down to an ending and delete the options nobody followed. We did exactly this, and the
            script that does it is still in the repo. {books.some((b) => b.id === METAMORPHOSIS) ? <Link href={`/story/${METAMORPHOSIS}/tree`}>The Metamorphosis</Link> : "The Metamorphosis"}{" "}
            shows the shape: 1, 3, 9 and 24 scenes on its first four levels, then 27, 32, 37. The tripling
            stops and long single lines take over.
          </p>
          <p>
            A book closed this way reads well through the first forks. After that you are turning pages in a
            story that has stopped asking you anything.
          </p>
          <div className="figs">
            <figure>
              <Figure shape={fullTree()} label="A tree with every option written: 1, 3, 9, 27 scenes" />
              <figcaption>
                <b>Fig. 2a</b> Every option written. Honest, and impossible past a few levels.
              </figcaption>
            </figure>
            <figure>
              <Figure shape={closedTree()} label="A tree closed one line per choice: long single lines after two forks" />
              <figcaption>
                <b>Fig. 2b</b> Closed one line per choice. Finished, but flat after the second fork.
              </figcaption>
            </figure>
            <figure>
              <Figure shape={weave()} label="A woven story: three strands with shared scenes and turns between them" />
              <figcaption>
                <b>Fig. 2c</b> Woven. Three strands, one shared scene per stage, turns that cross between them.
              </figcaption>
            </figure>
          </div>
          <p>
            Weaving is the third shape, and the one the skill now recommends by default. The plot is cut into stages and
            runs in a few strands side by side: the original, and two other courses the story takes because
            the protagonist chose otherwise. Each strand has one scene per stage, and every reading that
            stands there shares it. Paths part and meet again, so the book grows with stages times strands
            and no longer with the number of paths.
          </p>
          <div className="table-scroll">
            <table className="loose">
              <thead>
                <tr>
                  <th />
                  <th>Tree</th>
                  <th>Woven</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>What a scene is written from</td>
                  <td>Every earlier scene on its own path, plus up to 2 lasting changes noted per scene</td>
                  <td>The strand&rsquo;s premise and the plot up to that stage</td>
                </tr>
                <tr>
                  <td>Where a departure goes</td>
                  <td>A new scene of its own. It may rejoin the plot, or it must end within 3 scenes</td>
                  <td>A turn, then a road into the next stage of a strand, or an ending</td>
                </tr>
                <tr>
                  <td>How the book is finished</td>
                  <td>First levels in full, then one line per open choice</td>
                  <td>Every choice of every scene is written</td>
                </tr>
                <tr>
                  <td>What the size follows</td>
                  <td>The number of paths</td>
                  <td>Stages times strands, about 3 scenes for each</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3>What does one fork look like?</h3>
          <p>
            Here is a real one, from the second stage of <Link href={`/story/${PAW}`}>The Monkey&rsquo;s Paw</Link>.
            Sergeant-Major Morris has thrown the paw on the fire and Mr. White has pulled it out again. The
            book offers three options.
          </p>
          <Shot
            src="paw-fork.jpg"
            alt="The Monkey’s Paw open as a book. The left page is an engraved plate; the right page ends the scene The Paw Into the Fire with three numbered options: let the paw burn and thank Morris, give the paw back and send Morris away, keep the paw despite Morris’s warning."
          >
            <b>Fig. 3</b> The last page of a scene. The options are lines of the book, numbered, and the word
            &ldquo;read&rdquo; marks roads already written.
          </Shot>
          <figure className="diagram">
            <div className="scroll">
              <Fork />
            </div>
            <figcaption>
              <b>Fig. 4</b> The same fork as a graph, with the labels as the book prints them. Yellow lines
              go to a turn, pale lines into the original strand, violet lines into the strand Ashes Without
              Magic.
              <span className="dg-hint"> Scroll sideways to see all of it.</span>
            </figcaption>
          </figure>
          <p>
            One option stays on the course the scene belongs to and leads straight to that strand&rsquo;s
            next scene. The other two are departures. Each gets a scene of its own, called a turn, which
            shows the choice carried out and then ends on a second decision. The options of a turn are
            roads: each one leads into the next stage of some strand. Burn the paw and stake the savings, and
            you are in the strand called Ashes Without Magic. Change your mind, and you are back in the
            original with one extra scene behind you.
          </p>
          <p>
            Both turns can reach both strands, and two different turns arrive at the same scene. That is
            what merging means in practice.
          </p>
        </section>

        <section>
          <span className="label">Part 3 · The method</span>
          <h3>How stories are branched here</h3>
          <p>
            These are the rules the engine&rsquo;s prompts enforce. Most of them exist because we got the
            thing wrong first.
          </p>

          <h4>Rule 1: Find the decisions before you write a scene</h4>
          <p>
            A beat with no decision in it becomes a scene with a fake choice. So the bible is asked to build
            every beat around something the protagonist decides, and to state it as an event. The first beat
            of The Monkey&rsquo;s Paw has Mr. White &ldquo;choosing to press his friend for his tales of
            India&rdquo;. It is a small decision, but the opening scene can end on it.
          </p>
          <p className="lesson">
            Lesson: if you cannot say what the protagonist decides in a beat, you do not have a scene yet.
          </p>

          <h4>Rule 2: A strand is a standing fact</h4>
          <p>
            Each strand has a premise: one sentence saying what is lastingly different there, worded so that
            it is true however the reader got in. That wording is what lets two readings merge. A premise
            that describes a route (say, &ldquo;after refusing Morris twice&rdquo;) only fits the readers who
            took that route.
          </p>
          {strands.length > 1 && (
            <>
              <div className="table-scroll">
                <table className="loose">
                  <thead>
                    <tr>
                      <th>Strand</th>
                      <th>First stage</th>
                      <th>What is lastingly different</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strands.map((s) => (
                      <tr key={s.id}>
                        <td>{s.name}</td>
                        <td>{s.start + 1}</td>
                        <td>{s.premise || "Nothing. This is the plot of the source."}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small">
                The strand plan of The Monkey&rsquo;s Paw, read from the story as it stands. The plot has{" "}
                {paw?.bible?.beats.length} stages.
              </p>
            </>
          )}
          <p className="lesson">Lesson: write the premise as a state of the world, never as a route.</p>

          <h4>Rule 3: A strand changes the stakes and never removes them</h4>
          <p>
            Our first plan for The Monkey&rsquo;s Paw had a strand where the paw is burned and nothing
            happens. It was peaceful and dead. In the plan that shipped the paw still burns, but the wish for
            easy money survives it: Mr. White stakes his savings on a share offer, and the visitor from the
            firm still comes up the path.
          </p>
          <p className="lesson">Lesson: take the magic away if you like, but leave the trouble.</p>

          <h4>Rule 4: All strands keep one clock</h4>
          <p>
            Stage 6 is the same afternoon and the same visitor in every strand, with a different thing said
            or done. Our second plan let a strand run ahead of the others, and nothing could cross into it.
          </p>
          {sameHour.length > 1 && (
            <div className="table-scroll">
              <table className="loose">
                <thead>
                  <tr>
                    <th>Strand</th>
                    <th>Stage {STAGE + 1} as planned</th>
                  </tr>
                </thead>
                <tbody>
                  {sameHour.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td>{s.beats[STAGE]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="lesson">Lesson: a strand that runs ahead of the clock is a separate book.</p>

          <h4>Rule 5: A shared scene knows only what is certain</h4>
          <p>
            A shared scene is written from the premise and the plot up to its stage, never from one
            reader&rsquo;s history. It opens on the act that every road into it ends with, and it does not
            explain how things came to stand as they do. The engine also writes it only once. The first
            reading to arrive causes it to be written, and every later one is linked to the same scene.
          </p>
          <p className="lesson">Lesson: what differs by path stays out of a shared scene.</p>

          <h4>Rule 6: A departure gets a turn, and a turn must lead somewhere</h4>
          <p>
            A turn offers 2 or 3 roads, each into a different strand. The model is told to offer a strand
            only if its premise can hold after what just happened. From the halfway stage onward, one road may be an ending of
            its own. If the model returns fewer than two usable roads, the engine adds the road back to the
            course the reader left. Five turns in The Monkey&rsquo;s Paw still ended up with a single road,
            which the book shows as a plain page turn.
          </p>
          <p className="lesson">Lesson: the turn is where a choice is acknowledged, so never skip it.</p>

          <h4>Rule 7: A choice is a command and a dilemma</h4>
          <p>
            Every option is a command of at most ten words that starts with a verb and leaves out the
            protagonist&rsquo;s name. It is a decisive act: looking around, thinking and waiting do not
            count. The options pull toward different values, so that reasonable readers disagree, and they
            are similar in length and tone. The option that follows the source is not marked, and its
            position in the list is shuffled.
          </p>
          <p className="lesson">Lesson: if one option is obviously right, you have written a quiz.</p>

          <h4>Rule 8: Most of the book is story</h4>
          <p>
            A scene runs over 5 pages, 6 for the opening, and only the last page asks anything. A page holds
            30 to 50 words and one small step of the scene. The last page stays under 40 words because it
            shares its space with the options. Each page also carries a one-sentence brief for its picture:
            who is visible by appearance and never by name, one moment, and the framing.
          </p>
          <p className="lesson">Lesson: a reader who is asked on every page stops caring what is asked.</p>
        </section>

        <section>
          <span className="label">Part 4 · The live stories</span>
          <h3>What we measured on the shelf</h3>
          {books.length > 0 && (
            <>
              <p>
                For every story on the shelf we counted the scenes that go on (everything except endings) and
                how many of them offer more than one written way forward.
                {trees.length > 0 &&
                  ` In the ${trees.length} written as trees, that is ${Math.min(...shares)} to ${Math.max(...shares)} percent of scenes.`}
                {woven.map((b) => ` In ${b.title}, which is woven, it is ${pct(b.asking, b.goOn)} percent.`)}
              </p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Story</th>
                      <th>Shape</th>
                      <th>Scenes</th>
                      <th>Pages</th>
                      <th>Scenes that ask</th>
                      <th>Where branches meet</th>
                      <th>Readings</th>
                      <th>Length</th>
                    </tr>
                  </thead>
                  <tbody>
                    {books.map((b) => (
                      <tr key={b.id} className={b.woven ? "woven" : undefined}>
                        <td>
                          <Link href={`/story/${b.id}/tree`}>{b.title}</Link>
                        </td>
                        <td>{b.woven ? "woven" : "tree"}</td>
                        <td>{count(b.scenes)}</td>
                        <td>{count(b.pages)}</td>
                        <td>
                          {b.asking} of {b.goOn} · {pct(b.asking, b.goOn)}%
                        </td>
                        <td>{b.meeting || "none"}</td>
                        <td>{count(b.readings)}</td>
                        <td>
                          {b.shortest} to {b.longest}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small">
                Counted live from the stories as they stand, on choices that are already written. Length is
                the shortest and longest reading, in scenes. A reading is one way through the story from the
                opening to an ending.
              </p>

              <div className="profiles">
                {books.map((b) => (
                  <div key={b.id} className="profile">
                    <span>{b.title}</span>
                    <div className="strip" role="img" aria-label={`Share of scenes that ask, from the start of ${b.title} to its end`}>
                      {b.profile.map((share, i) => (
                        <i key={i} style={{ opacity: share < 0 ? 0.06 : 0.14 + share * 0.86 }} className={share > 0 ? "on" : undefined} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="small">
                <b>Fig. 5</b> Each strip is one story from first scene to last. A bright cell is a stretch
                where most scenes ask a question; a dim one is a stretch of page-turning. The trees are bright
                at the left and dark after it.
              </p>
              <p>
                One caveat about these numbers. They measure structure and nothing else. A scene that
                &ldquo;asks&rdquo; has more than one written way forward; the count says nothing about whether
                the question is a good one, and we have not measured readers.
              </p>
            </>
          )}

          <p>
            The two shapes look different on the map, which every story has. A woven story is a grid: strands
            down the side, stages across, turns hanging between them. A closed tree is a comb.
          </p>
          <div>
            <Shot
              src="paw-map.jpg"
              alt="The map of The Monkey’s Paw: 74 scenes laid out in three horizontal bands, one per strand, with smaller turn scenes between the columns."
            >
              <b>Fig. 6a</b> The Monkey&rsquo;s Paw, woven. Three bands are the three strands.
            </Shot>
            <Shot
              src="metamorphosis-map.jpg"
              alt="The map of The Metamorphosis: 480 scenes drawn as a tall column of long horizontal lines, too tall to fit the window."
            >
              <b>Fig. 6b</b> Part of The Metamorphosis, a tree of 480 scenes. After the first forks each row is a
              single line running to its ending.
            </Shot>
          </div>
          <p>
            A story can be shown two ways. The older one is a book: a cover you open, then one spread per
            screen with a plate on one page and words on the other, as in Fig. 3. The newer one, and the
            default for every story made from now on, sets the words as a caption of 20 to 38 words over a
            full-width picture, one frame at a time. Napoleon is the first story on the shelf made that way.
          </p>
          <div className="shots">
            <Shot
              src="paw-cover.jpg"
              alt="The closed book of The Monkey’s Paw: a brown leather cover with the title in gold, lying on a dark desk beside a fountain pen."
            >
              <b>Fig. 7a</b> The cover of a book-format story. Click it and it opens.
            </Shot>
            <Shot
              src="napoleon-caption.jpg"
              alt="A documentary frame from Napoleon: a painted fort on a headland with ships below, and a caption about Bonaparte building batteries round the harbour of Toulon."
            >
              <b>Fig. 7b</b> A documentary frame from Napoleon, third of six in the opening scene.
            </Shot>
          </div>
          <Shot
            src="napoleon-fork.jpg"
            alt="The last frame of Napoleon’s opening scene. Under a caption about 13 Vendémiaire, three options are offered: parley with the section leaders before firing, refuse Barras and leave the guns unmanned, fire grapeshot into the royalist columns."
          >
            <b>Fig. 8</b> The decision at the end of Napoleon&rsquo;s opening scene: the last caption, then one
            plate for each option.
          </Shot>
        </section>

        <section>
          <span className="label">Part 5 · Real time</span>
          <h3>Can a story branch while you read it?</h3>
          <p>
            Every story on the shelf is finished before anyone opens it: written to the last ending, drawn,
            sealed. That is safe and it is also a ceiling. A sealed story can only offer the choices we paid
            to write. The other way is to write the next scene while you are reading this one, so the book
            has no back wall. Whether that works is a question of speed, so we timed it.
          </p>
          <div className="table-scroll">
            <table className="loose">
              <thead>
                <tr>
                  <th>Step</th>
                  <th>Time</th>
                  <th>How we got it</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Reading one caption</td>
                  <td>8 to 10 seconds</td>
                  <td>An estimate: about 30 words at an ordinary reading pace</td>
                </tr>
                <tr>
                  <td>Drawing one wide picture, GPU warm</td>
                  <td>4 to 6 seconds</td>
                  <td>Four pictures in a row at 896 by 504 on the T4</td>
                </tr>
                <tr>
                  <td>The first picture after the GPU has slept</td>
                  <td>25 seconds</td>
                  <td>One request, after the GPU&rsquo;s 60-second idle shutdown</td>
                </tr>
                <tr>
                  <td>Writing one scene: five captions and its choices</td>
                  <td>about 30 seconds</td>
                  <td>Napoleon&rsquo;s 57 scenes took 6.1 minutes, five at a time</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="small">
            Each figure is from one short run on one machine. Treat them as the right size, not as a
            benchmark.
          </p>
          <p>
            Two things follow. Pictures already keep up: one draws in about half the time it takes to read
            the caption before it. Scenes do not, if you wait for the click. Thirty seconds of nothing after
            a choice is where a reader leaves.
          </p>
          <p>
            But a scene takes 45 to 60 seconds to read, and the engine knows the two or three places you can
            go next. So the reader now writes ahead: the moment you arrive at a scene, it starts writing
            every scene its choices lead to, side by side, and draws the opening picture of each as soon as
            its text exists. By the time you reach the decision, all of them are usually waiting. The rest
            of the chosen scene&rsquo;s pictures draw one page ahead of you.
          </p>
          <div className="table-scroll">
            <table className="loose">
              <thead>
                <tr>
                  <th />
                  <th>Written when you click</th>
                  <th>Written ahead</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Wait after a choice</td>
                  <td>About 30 seconds</td>
                  <td>None, if you took longer than 30 seconds over the scene</td>
                </tr>
                <tr>
                  <td>Scenes written for each scene read</td>
                  <td>1</td>
                  <td>2 or 3</td>
                </tr>
                <tr>
                  <td>What is wasted</td>
                  <td>Nothing</td>
                  <td>In a tree, every scene you did not pick. In a woven story, little: another reading arrives there</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            That last row is why weaving and real time fit together. A tree written ahead throws away two
            scenes in three. A woven story keeps them, because the scene you passed over is a shared scene
            or a turn that some other road leads into.
          </p>
          <p>
            What would make this good, and not only possible, is the two models. The text model has to hold
            a plan across scenes it writes minutes apart, which is the job the strands and the
            &ldquo;what is certain&rdquo; list do for it now; the one we use manages it with slips (see the
            pitfalls below). The picture model has to draw what the caption says at the speed this one
            draws, and this one does not: it is fast because it is small, and it wanders because it is small.
            A model that follows the page as well as the large ones do, in five seconds, is the missing
            piece. With both, nothing has to be sealed, and a story can keep going for as long as someone is
            reading it.
          </p>
          <p className="lesson">
            Lesson: you do not need a faster model to remove the wait, only to start before the reader asks.
          </p>
        </section>

        <section>
          <span className="label">Part 6 · Limits</span>
          <h3>What still goes wrong</h3>

          <h4>Pitfall 1: Small differences do not survive a shared scene</h4>
          <p>
            What a choice changes for good is which strand you are in. Lock the paw in the bureau or hand it
            to Herbert: the next shared scene is the same either way, and it does not know which you did.
            This is the price of merging, and we pay it knowingly.
          </p>
          <p className="lesson">Lesson: do not promise the reader a memory the structure cannot keep.</p>

          <h4>Pitfall 2: A road can cross where it should not</h4>
          <p>
            In The Monkey&rsquo;s Paw there is a turn, late in the strand where Herbert has been buried,
            with a road into the last scene of the strand where he lost an arm and lived. The prompt tells
            the model to offer a road only if everything that strand takes for granted can be true. The model
            offered it anyway. Our check script is structural, so it passed.
          </p>
          <p className="lesson">
            Lesson: a check can prove the graph is whole. Someone still has to read the story.
          </p>

          <h4>Pitfall 3: Pictures ignore the page, and faces drift</h4>
          <p>
            Look again at Fig. 3. The brief for that plate asked for a thin old man&rsquo;s hand snatching a
            smoking paw from the coals. The picture has two men standing in a room, one of them in a hat. One
            seed per story keeps the rendering style steady. It does not keep a face. The image model also
            reads only the start of a long prompt, which is why the style and the period go first.
          </p>
          <p className="lesson">
            Lesson: with a model this small, expect the style to hold and the details to wander.
          </p>

          <h4>Pitfall 4: Everything inherits the plan</h4>
          <p>
            Scenes are written from the strands, so a flaw in a strand shows up in every scene of it. The
            source is also capped at 144,000 characters, and whatever its length the plot is reduced to at
            most ten beats. A long novel fed in whole is read only as far as the cap.
          </p>
          <p className="lesson">Lesson: read the strand plan stage by stage before a single scene is written.</p>
        </section>

        <section>
          <span className="label">Part 7 · The rules, as a skill</span>
          <h3>Get the skill</h3>
          <p>
            Everything above, and the rest of how these stories are made (designing a choice, pacing pages,
            keeping one picture style, laying the story out as a book, checking the graph), is one file an
            agent can follow. It works with Claude Code, OpenAI Codex and other agents that read SKILL.md.
          </p>
          <div className="skill-get">
            <div>
              <span className="label">Install for Claude Code</span>
              <pre>{install("~/.claude")}</pre>
            </div>
            <div>
              <span className="label">Install for OpenAI Codex</span>
              <pre>{install("~/.agents")}</pre>
            </div>
            <a className="btn" href={FILE} download="SKILL.md">
              Download SKILL.md <span className="ar">→</span>
            </a>
          </div>
          <p className="credit">
            The skill combines and rewrites three public skills: interactive-fiction from jwynia/agent-skills
            (MIT), interactive-fiction and adaptation from danjdewhurst/story-skills (MIT), and visual-novel
            and dialogue-systems from gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0). The structure
            names in its table follow Sam Kabo Ashwell&rsquo;s survey of patterns in choice-based games.
          </p>
        </section>

        <section>
          <span className="label">Summary</span>
          <h3>The short version</h3>
          <ul className="rules">
            <li>
              A tree triples at every level, so it gets closed one line per choice and stops asking after the
              first forks.
              {shares.length > 0 &&
                ` On our trees, ${Math.min(...shares)} to ${Math.max(...shares)} percent of continuing scenes still ask.`}
            </li>
            <li>
              Weaving runs the plot in three strands that share one scene per stage, so readings merge and
              the book stays small.
            </li>
            <li>
              A strand is a standing fact. It keeps the stakes, and it keeps the same clock as the original.
            </li>
            <li>
              A departure gets a turn that shows the choice carried out, then roads into the next stage of a
              strand.
            </li>
            <li>
              Five short pages a scene, and the decision only on the last one.
            </li>
            <li>
              The structure can be checked by a script. Continuity and pictures cannot, so read the story
              before you call it finished.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
