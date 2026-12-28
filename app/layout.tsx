import type { Metadata } from "next";
import { Aref_Ruqaa, Cormorant_Garamond, EB_Garamond, IM_Fell_DW_Pica, Rakkas, Inter_Tight, JetBrains_Mono, Literata, Newsreader } from "next/font/google";
import "./globals.css";

// Same three families as interactstudio.space.
const sans = Inter_Tight({ variable: "--font-sans", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-serif", subsets: ["latin"], style: ["normal", "italic"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });
// The book itself: a text face made for long reading, and a display face for chapter marks and titles.
const book = Literata({ variable: "--font-book", subsets: ["latin"], style: ["normal", "italic"] });
const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
});

// The manuscript pages of an inquiry: a book face for the text, a pen face for names and titles.
const folio = EB_Garamond({ variable: "--font-folio", subsets: ["latin"], style: ["normal", "italic"] });
const ruqaa = Aref_Ruqaa({ variable: "--font-ruqaa", subsets: ["latin", "arabic"], weight: ["400", "700"] });
// The same story set as an old printed book of the Nights: a seventeenth-century book face, and a cut-reed display face.
const fell = IM_Fell_DW_Pica({ variable: "--font-fell", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const rakkas = Rakkas({ variable: "--font-rakkas", subsets: ["latin", "arabic"], weight: "400" });

export const metadata: Metadata = {
  title: "Inkfork",
  description: "Turn any story into a branching comic you steer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable} ${book.variable} ${display.variable} ${folio.variable} ${ruqaa.variable} ${fell.variable} ${rakkas.variable}`}>
      <body>{children}</body>
    </html>
  );
}
