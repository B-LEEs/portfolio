import { RevealText } from "@/components/RevealText";
import { Section } from "@/components/Section";
import { Squiggle } from "@/components/Squiggle";
import { about, contact, projects, site } from "@/content";

const nav = [
  { href: "#home", label: "Home" },
  { href: "#about", label: "About" },
  { href: "#projects", label: "Projects" },
  { href: "#contact", label: "Contact" },
];

export default function Home() {
  const contactLinks = [
    contact.email && { label: "Email", value: contact.email, href: `mailto:${contact.email}` },
    contact.linkedin && { label: "LinkedIn", value: prettyUrl(contact.linkedin), href: contact.linkedin },
    contact.github && { label: "GitHub", value: prettyUrl(contact.github), href: contact.github },
    contact.phone && { label: "Phone", value: contact.phone, href: `tel:${contact.phone.replace(/[^\d+]/g, "")}` },
  ].filter(Boolean) as { label: string; value: string; href: string }[];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-[var(--background)] via-[var(--background)]/80 to-transparent">
        <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5 sm:px-12">
          <a href="#home" className="text-sm font-medium tracking-tight text-white">
            {initials(site.name)}
          </a>
          <ul className="flex gap-5 text-sm text-zinc-400 sm:gap-8">
            {nav.slice(1).map((item) => (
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

        <Section id="home">
          <p className="mb-6 text-sm uppercase tracking-[0.3em] text-zinc-500">Portfolio</p>
          <h1 className="text-6xl font-semibold leading-[0.95] tracking-tight text-white sm:text-8xl">
            {site.name}
          </h1>
          <p className="mt-8 max-w-xl text-lg text-zinc-400 sm:text-xl">{site.tagline}</p>
          <div className="mt-16 flex justify-center sm:mt-24">
            <a
              href="#about"
              data-squiggle="start"
              aria-label="Scroll to About"
              className="grid h-12 w-12 place-items-center rounded-full border border-white/15 text-zinc-400 transition-colors hover:border-white/40 hover:text-white"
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
              <li key={project.title} className="grid gap-4 sm:grid-cols-[4rem_1fr]">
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

        <Section id="contact" className="pb-40">
          <div className="text-center">
            <div data-squiggle="end" className="mx-auto h-px w-px" />
            <SectionLabel>Contact</SectionLabel>
            <h2 className="text-5xl font-semibold tracking-tight text-white sm:text-7xl">Let&apos;s talk.</h2>
            <p className="mx-auto mt-6 max-w-md text-lg text-zinc-400">
              The line ends here. Reach out any way you like.
            </p>
            <ul className="mx-auto mt-14 flex max-w-2xl flex-wrap justify-center gap-3 text-left">
              {contactLinks.map((link) => (
                <li key={link.label} className="w-full sm:w-[calc(50%-0.375rem)]">
                  <a
                    href={link.href}
                    {...(link.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="group flex flex-col rounded-2xl border border-white/10 px-5 py-4 transition-colors hover:border-[var(--accent)]/60 hover:bg-white/[0.03]"
                  >
                    <span className="text-xs uppercase tracking-[0.2em] text-zinc-500">{link.label}</span>
                    <span className="mt-1 truncate text-white">{link.value}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </main>

      <footer className="relative z-10 pb-10 text-center text-xs text-zinc-600">
        © {site.name}
      </footer>
    </>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-10 text-sm uppercase tracking-[0.3em] text-[var(--accent)]">{children}</p>;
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

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function prettyUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
