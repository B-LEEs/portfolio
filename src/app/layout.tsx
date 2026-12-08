import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Cosmos } from "@/components/Cosmos";
import { site } from "@/content";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
        <Cosmos />
        {children}
      </body>
    </html>
  );
}
