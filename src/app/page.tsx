import type { IconType } from "react-icons";
import { FiGithub, FiLinkedin, FiMail, FiPhone } from "react-icons/fi";
import { RevealText } from "@/components/RevealText";
import { Section } from "@/components/Section";
import { Squiggle } from "@/components/Squiggle";
import { about, contact, contactHeading, projects, site } from "@/content";

const nav = [
  { href: "#about", label: "About" },
  { href: "#projects", label: "Projects" },
  { href: "#contact", label: "Contact" },
];

export default function Home() {
  const contactLinks = [
    contact.email && { label: "Email", value: contact.email, href: `mailto:${contact.email}`, icon: FiMail },
    contact.linkedin && { label: "LinkedIn", value: prettyUrl(contact.linkedin), href: contact.linkedin, icon: FiLinkedin },
    contact.github && { label: "GitHub", value: prettyUrl(contact.github), href: contact.github, icon: FiGithub },
    contact.phone && {
      label: "Phone",
      value: contact.phone,
      href: `tel:${contact.phone.replace(/[^\d+]/g, "")}`,
      icon: FiPhone,
    },
  ].filter(Boolean) as { label: string; value: string; href: string; icon: IconType }[];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-[var(--background)] via-[var(--background)]/80 to-transparent">
        <nav className="mx-auto flex max-w-5xl items-center justify-end px-6 py-5 sm:px-12">
          <ul className="flex gap-5 text-sm text-zinc-400 sm:gap-8">
            {nav.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="transition-colors hover:text-white">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="relative overflow-x-clip">
        <Squiggle />

        {/* Home: just the trailhead for now */}
        <Section id="home" stop={false}>
          <div className="flex flex-col items-center text-center">
            <p className="text-xs uppercase tracking-[0.4em] text-zinc-500">Scroll to follow the trail</p>
            <a
              href="#about"
              data-trail-start
              aria-label="Start: scroll to About"
              className="mt-8 grid h-12 w-12 place-items-center rounded-full border border-white/15 text-zinc-400 transition-colors hover:border-white/40 hover:text-white"
            >
              ↓
            </a>
          </div>
        </Section>

        <Section id="about">
          <SectionLabel>About me</SectionLabel>
          <div className="space-y-10">
            {about.map((paragraph, i) => (
              <RevealText
                key={i}
                text={paragraph}
                className="text-3xl font-medium leading-snug tracking-tight text-white sm:text-5xl sm:leading-tight"
              />
            ))}
          </div>
        </Section>

        <Section id="projects">
          <SectionLabel>Projects</SectionLabel>
          <ul className="space-y-16">
            {projects.map((project, i) => (
              <li key={project.title} className="grid gap-4 sm:grid-cols-[3.5rem_1fr]">
                <span className="font-mono text-sm text-zinc-500">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{project.title}</h3>
                  <RevealText text={project.description} className="mt-3 text-lg leading-relaxed text-white sm:text-xl" />
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    {project.tech.map((t) => (
                      <span key={t} className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400">
                        {t}
                      </span>
                    ))}
                    {project.repo && <ProjectLink href={project.repo}>Code</ProjectLink>}
                    {project.live && <ProjectLink href={project.live}>Live</ProjectLink>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="contact" stop={false} glow className="pb-40">
          <div className="text-center">
            <div data-trail-end className="mx-auto h-px w-px" />
            <div className="mt-10">
              <SectionLabel>Contact</SectionLabel>
            </div>
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">{contactHeading.title}</h2>
            <p className="mx-auto mt-6 max-w-md text-lg text-zinc-400">{contactHeading.subtitle}</p>
            <ul className="mx-auto mt-14 flex max-w-2xl flex-wrap justify-center gap-3 text-left">
              {contactLinks.map(({ label, value, href, icon: Icon }) => (
                <li key={label} className="w-full sm:w-[calc(50%-0.375rem)]">
                  <a
                    href={href}
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="group flex items-center gap-4 rounded-2xl border border-white/10 px-5 py-4 transition-colors hover:border-[var(--accent)]/60 hover:bg-white/[0.03]"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/5 text-zinc-300 transition-colors group-hover:bg-[var(--accent)] group-hover:text-black">
                      <Icon aria-hidden className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs uppercase tracking-[0.2em] text-zinc-500">{label}</span>
                      <span className="mt-0.5 block truncate text-white">{value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </main>

      <footer className="relative z-10 pb-10 text-center text-xs text-zinc-600">© {site.name}</footer>
    </>
  );
}

// Section labels warm up from grey to the accent color as the trail reaches them.
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mb-10 text-sm uppercase tracking-[0.3em]"
      style={{ color: "color-mix(in srgb, var(--accent) calc(var(--reach, 1) * 100%), #52525b)" }}
    >
      {children}
    </p>
  );
}

function ProjectLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="rounded-full bg-white/10 px-3 py-1 text-xs text-white transition-colors hover:bg-white/20"
    >
      {children} ↗
    </a>
  );
}

function prettyUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
