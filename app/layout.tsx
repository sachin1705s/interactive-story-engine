import type { Metadata } from "next";
import { Cormorant_Garamond, Inter_Tight, JetBrains_Mono, Literata, Newsreader } from "next/font/google";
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

export const metadata: Metadata = {
  title: "Inkfork",
  description: "Turn any story into a branching comic you steer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable} ${book.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
