import type { Metadata } from "next";
import { Pixelify_Sans, Silkscreen } from "next/font/google";
import { Cosmos } from "@/components/Cosmos";
import { site } from "@/content";
import "./globals.css";

// Pixel fonts: Pixelify Sans for reading, Silkscreen for small labels.
const pixel = Pixelify_Sans({
  variable: "--font-pixel",
  subsets: ["latin"],
});

const label = Silkscreen({
  variable: "--font-label",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: site.title,
  description: site.description,
};

// Runs before the first paint: decides whether the opening plays, so the page never
// flashes into view first. With reduced motion, or a link to a section (#about), it doesn't.
// When it plays, the page always starts at the top, like a fresh load.
const introScript = `try{var d=document.documentElement,p=!(matchMedia("(prefers-reduced-motion: reduce)").matches||location.hash);d.dataset.intro=p?"playing":"done";if(p)history.scrollRestoration="manual"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${pixel.variable} ${label.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
        <Cosmos />
        {children}
      </body>
    </html>
  );
}
