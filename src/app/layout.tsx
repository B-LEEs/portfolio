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

// Runs before the first paint: decides whether the black hole intro plays, so the page never
// flashes into view first. With reduced motion, or a link to a section (#about), it doesn't.
const introScript = `try{var d=document.documentElement;d.dataset.intro=(matchMedia("(prefers-reduced-motion: reduce)").matches||location.hash)?"done":"playing"}catch(e){}`;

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
