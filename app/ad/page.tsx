import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Ten Minutes · Inkfork",
  description:
    "An interactive fashion ad: her boyfriend arrives in ten minutes, she is in a bathrobe, and the viewer picks her top, pants and shoes.",
};

const AD = "/ads/ten-minutes/index.html";

export default function AdPage() {
  return (
    <div className="wrap">
      <header className="nav bar">
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/interact-studio-logo.jpg" alt="" width={28} height={28} />
          inkfork
        </Link>
        <h1>Ad</h1>
        <nav className="links" aria-label="Primary">
          <Link href="/#stories">Stories</Link>
          <Link href="/film">The film</Link>
          <Link href="/skill">Field guide</Link>
        </nav>
      </header>

      <main className="skill note film-page">
        <div className="eyebrow">
          <span className="sq" style={{ background: "var(--pink)" }} />
          <span className="label">Inkfork Video · interactive ad · rough cut</span>
        </div>
        <h2>
          Ten Minutes: her boyfriend is on his way, and you <em>dress her</em>.
        </h2>
        <p className="lede first">
          She is in a bathrobe and he arrives in ten minutes. She asks which top, which pants and which
          shoes; the clip stops on each question and three options appear. The 27 possible outfits each
          have their own picture, and a link at the end opens a sample cart with the three pieces chosen.
        </p>

        <div
          style={{
            width: "min(100%, 400px)",
            aspectRatio: "9 / 16",
            margin: "2rem auto 0.75rem",
            background: "#000",
            overflow: "hidden",
          }}
        >
          <iframe
            src={AD}
            title="Ten Minutes, the interactive ad"
            allow="fullscreen; autoplay"
            allowFullScreen
            style={{ width: "100%", height: "100%", border: 0, display: "block" }}
          />
        </div>
        <p className="small" style={{ textAlign: "center" }}>
          <a href={AD}>Open the ad in its own tab</a> for the full window. Sound on.
        </p>

        <section>
          <div className="label">What is real</div>
          <h3>Nothing in it is: the woman, her voice and the label are made up.</h3>
          <p>
            The woman and her voice are AI-generated, and Saat Rasta is a label invented for this cut, so
            the cart has nothing to buy. A licensed actor and a real catalogue replace them in a campaign.
          </p>
        </section>

        <section>
          <div className="label">How it was made</div>
          <h3>Thirteen clips filmed ahead, one made while you watch.</h3>
          <p>
            One still of the woman and nine product stills are the references for every other picture.
            The opening, the nine item clips and three ready-made endings are filmed ahead, each framed to
            show only the piece being picked so that it fits every outfit. Where she talks to the camera
            the video model speaks the line and one voice is laid over it afterwards; where only legs or
            shoes are in frame the line is recorded separately.
          </p>
          <p>
            With its own server running, the ending is made live and she thanks the viewer by name. This
            copy has no server behind it, so it plays the ready-made ending for the chosen top and the
            name is not spoken. The source is in <code>ad/</code> in the repository.
          </p>
        </section>
      </main>
    </div>
  );
}
