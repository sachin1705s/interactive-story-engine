import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { measure, type Measure } from "@/lib/measure";
import { listStories, readStory } from "@/lib/store";

export const metadata: Metadata = {
  title: "Why branching stories go flat · Inkfork",
  description:
    "A research note on branching narrative: what a tree of choices costs, where it goes flat, and how weaving strands keeps every scene asking. With the rules as an agent skill.",
};
export const dynamic = "force-dynamic";

const FILE = "/skill/branching-adaptation/SKILL.md";
const INSTALL = `mkdir -p ~/.claude/skills/branching-adaptation
curl -fsSL https://inkfork-eta.vercel.app${FILE} \\
  -o ~/.claude/skills/branching-adaptation/SKILL.md`;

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

// --------------------------------------------------------------------- page

export default async function SkillPage() {
  const raw = readFileSync(
    path.join(process.cwd(), ".claude", "skills", "branching-adaptation", "SKILL.md"),
    "utf8",
  );
  // Drop the YAML header; the page shows the body.
  const body = raw.replace(/^---[\s\S]*?---\s*/, "");

  const books: Measure[] = [];
  for (const summary of await listStories().catch(() => [])) {
    const story = summary.status === "ready" ? await readStory(summary.id).catch(() => null) : null;
    const m = story ? measure(story) : null;
    if (m && m.scenes >= 20) books.push(m);
  }
  books.sort((a, b) => Number(a.woven) - Number(b.woven) || b.scenes - a.scenes);
  const trees = books.filter((b) => !b.woven);
  const woven = books.filter((b) => b.woven);
  const shares = trees.map((b) => pct(b.asking, b.goOn));

  return (
    <div className="wrap">
      <header className="nav bar">
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
          inkfork
        </Link>
        <h1>Research note</h1>
        <nav className="links" aria-label="Primary">
          <Link href="/#stories">Stories</Link>
        </nav>
      </header>

      <main className="skill note">
        <div className="eyebrow">
          <span className="sq" style={{ background: "var(--pink)" }} />
          <span className="label">Research note · branching narrative</span>
        </div>
        <h2>
          Why branching stories go <em>flat</em>, and what weaving does about it.
        </h2>
        <p className="lede">
          A story that offers three options a scene cannot be written as a tree: thirteen scenes deep it has
          more than a million of them. The usual way out keeps the first forks and quietly stops asking. We
          measured that on our own books, then changed the shape of the story so that branches meet again.
        </p>

        <section>
          <span className="label">1 · The problem</span>
          <h3>A tree cannot afford its own choices</h3>
          <p>
            Each choice in a tree leads to a scene nobody else reaches. Three options a scene means 3 scenes,
            then 9, then 27. Every scene has to be written and, here, drawn five times over, once per page. So
            a tree gets finished by cheating: write the first two levels in full, then follow one option per
            scene down to an ending and delete the options nobody followed.
          </p>
          <p>
            The result reads well through the first forks. After that the reader is turning pages in a story that no
            longer asks them anything.
          </p>
          <div className="figs">
            <figure>
              <Figure shape={fullTree()} label="A tree with every option written: 1, 3, 9, 27 scenes" />
              <figcaption>
                <b>Fig. 1a</b> Every option written. Honest, and impossible past a few levels.
              </figcaption>
            </figure>
            <figure>
              <Figure shape={closedTree()} label="A tree closed one line per choice: long single lines after two forks" />
              <figcaption>
                <b>Fig. 1b</b> Closed one line per choice. Finished, but flat after the second fork.
              </figcaption>
            </figure>
            <figure>
              <Figure shape={weave()} label="A woven story: three strands with shared scenes and turns between them" />
              <figcaption>
                <b>Fig. 1c</b> Woven. Three strands, one shared scene per stage, turns that cross between them.
              </figcaption>
            </figure>
          </div>
        </section>

        {books.length > 0 && (
          <section>
            <span className="label">2 · Measurement</span>
            <h3>How much of each book still asks</h3>
            <p>
              For every book on this shelf we counted the scenes that go on (everything except endings) and how
              many of them offer more than one written way forward.
              {trees.length > 0 &&
                ` In the ${trees.length} books written as trees, that is ${Math.min(...shares)} to ${Math.max(...shares)} percent of scenes.`}
              {woven.map((b) => ` In ${b.title}, which is woven, it is ${pct(b.asking, b.goOn)} percent.`)}
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Book</th>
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
              Counted live from the stories as they stand, on choices that are already written. Length is the
              shortest and longest reading, in scenes. A reading is one way through the book from the opening
              to an ending.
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
              <b>Fig. 2</b> Each strip is one book from first scene to last. A bright cell is a stretch where
              most scenes ask a question; a dim one is a stretch of page-turning. The trees are bright at the
              left and dark after it.
            </p>
          </section>
        )}

        <section>
          <span className="label">3 · The change</span>
          <h3>Weave strands instead of growing branches</h3>
          <p>
            A woven story is a graph. The plot is cut into stages and runs in a few strands side by side: the
            original, and two other courses the same story takes because the protagonist chose otherwise. Each
            strand has one scene per stage, and every reading that stands there shares it.
          </p>
          <ol className="rules">
            <li>
              <b>A strand is a standing fact, not a path.</b> Its premise says what is lastingly different,
              worded so it is true however the reader got there. That is what lets readings merge.
            </li>
            <li>
              <b>A strand changes the stakes and never removes them.</b> Our first plan for The Monkey&rsquo;s
              Paw had a strand where the paw is burned and nothing happens. It was peaceful and dead. The
              danger has to survive in another form.
            </li>
            <li>
              <b>All strands keep one clock.</b> Stage five is the same morning and the same knock at the door
              in every strand. Our second plan let a strand run ahead, and nothing could cross into it.
            </li>
            <li>
              <b>A departure gets a scene of its own.</b> The turn shows the choice carried out, then ends on
              a decision between roads into the next stage of different strands, or an ending.
            </li>
            <li>
              <b>A shared scene knows only what is certain.</b> It is written from the premise and the plot so
              far, never from one reader&rsquo;s history, so it is true for everyone who arrives.
            </li>
          </ol>
          <p>
            The cost is plain and worth stating: small differences between two paths do not survive a shared
            scene. What a choice changes for good is which strand the reader is in. In exchange the book grows
            with stages times strands, about three scenes for each, instead of with the number of paths.
          </p>
        </section>

        <section>
          <span className="label">4 · The rules, as a skill</span>
          <h3>Take the method</h3>
          <p>
            Everything above, and the rest of how these books are made (finding the decisions in a plot,
            designing a choice, pacing pages, keeping one picture style, laying the story out as a book), is
            one file an agent can follow. It works with Claude Code and other agents that read SKILL.md.
          </p>
          <div className="skill-get">
            <div>
              <span className="label">Install for Claude Code</span>
              <pre>{INSTALL}</pre>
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
          <span className="label">The file</span>
          <pre className="skill-body">{body}</pre>
        </section>
      </main>
    </div>
  );
}
