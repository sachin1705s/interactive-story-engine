import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Napoleon, filmed · Inkfork",
  description:
    "A branching film of Napoleon's life: 54 short clips, 8 decisions, 8 endings. How it was made, what was checked after filming, and what is still wrong with it.",
};

const FILM = "/films/napoleon/index.html";

export default function FilmPage() {
  return (
    <div className="wrap">
      <header className="nav bar">
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
          inkfork
        </Link>
        <h1>Film</h1>
        <nav className="links" aria-label="Primary">
          <Link href="/#stories">Stories</Link>
          <Link href="/skill">Field guide</Link>
        </nav>
      </header>

      <main className="skill note film-page">
        <div className="eyebrow">
          <span className="sq" style={{ background: "var(--pink)" }} />
          <span className="label">Inkfork Video · first film · work in progress</span>
        </div>
        <h2>
          Napoleon, filmed: 54 clips, and eight places where you <em>decide</em>.
        </h2>
        <p className="lede first">
          The same woven story as the picture book on this site, retold as video. It opens on a map of
          France in 1793 and ends in one of eight places, among them Saint Helena, a rose garden outside
          Paris and a barge on the Nile. Most scenes cut straight to the next; eight of them stop and ask.
        </p>

        <div className="film-frame">
          <iframe src={FILM} title="Napoleon, the branching film" allow="fullscreen; autoplay" allowFullScreen />
        </div>
        <p className="small">
          <a href={FILM}>Open the film in its own tab</a> for the full window and the map of every path.
          Keys: 1 to 9 choose, Space pauses, M mutes, F goes full screen.
        </p>

        <section>
          <div className="label">How it was made</div>
          <h3>One clip per scene, and a check after every clip.</h3>
          <p>
            Each scene is written as a shot: a place, one action, what is heard, and a length between six
            and fourteen seconds set by how much is said. A video model films each shot once, with a
            reference still for each recurring person. The two maps are not generated: they are drawn from
            Natural Earth data with the names set in type, because a video model cannot letter a map.
          </p>
          <p>
            The narrator is a separate voice laid over the clips afterwards. The first version let the
            video model narrate, and it babbled before the words, garbled dates and slipped into French
            and Japanese. Every clip is now transcribed on a laptop and laid against its script, and six
            frames of it are read against the scene as written. Speech nobody wrote is faded out, dead
            time is cut without cutting a word, and scenes that fail are rewritten and filmed again.
          </p>
        </section>

        <section>
          <div className="label">What is still wrong</div>
          <h3>It is a first cut.</h3>
          <p>
            About half the clips score three out of five against their script: the place and the people
            are right, but the action is only partly there, or Napoleon is small in the frame. The Guard
            at Waterloo walks through standing wheat under a blue sky. Faces drift between scenes. France
            on the opening map has today&rsquo;s outline, which is close to 1793 but not exact. Real events
            are narrated from the record; the roads not taken are invented, and say so by where they go.
          </p>
        </section>

        <section>
          <div className="label">Take it with you</div>
          <h3>The film is a file format, too.</h3>
          <p>
            The film travels as a Narrative Context Protocol document with the branch graph and the clips
            described in two extension payloads, next to the MP4s and a page that plays them offline.
            The document for this film is <a href="/films/napoleon/story.ncp.json">story.ncp.json</a>.
          </p>
        </section>
      </main>
    </div>
  );
}
