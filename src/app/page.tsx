import { PixelIcon, icons } from "@/components/PixelIcon";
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
    contact.email && { label: "Email", value: contact.email, href: `mailto:${contact.email}`, icon: icons.mail },
    contact.linkedin && { label: "LinkedIn", value: prettyUrl(contact.linkedin), href: contact.linkedin, icon: icons.linkedin },
    contact.github && { label: "GitHub", value: prettyUrl(contact.github), href: contact.github, icon: icons.github },
  ].filter(Boolean) as { label: string; value: string; href: string; icon: string[] }[];

  return (
    <>
      <header data-intro-hide className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-[var(--background)] via-[var(--background)]/70 to-transparent">
        <nav className="mx-auto flex max-w-5xl items-center justify-end px-6 py-5 sm:px-12">
          <ul className="flex gap-5 font-mono text-xs uppercase text-muted sm:gap-8">
            {nav.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="transition-colors hover:text-[var(--accent)]">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main data-intro-hide className="relative overflow-x-clip">
        <Squiggle />

        {/* Home: the name on the left, the galaxy on the right. The glowing dot is born in the galaxy. */}
        <Section id="home" stop={false} align="left">
          <h1 className="pixel-shadow mt-[38vh] text-6xl font-bold leading-[0.95] text-[var(--foreground)] sm:text-8xl md:mt-0">
            {site.name.split(" ").map((part) => (
              <span key={part} className="block">
                {part}
              </span>
            ))}
          </h1>
          <div data-trail-start className="h-px w-px" />
        </Section>

        <Section id="about" align="left">
          <SectionLabel>About me</SectionLabel>
          <div className="space-y-8">
            {about.map((paragraph, i) => (
              <RevealText key={i} text={paragraph} className="text-2xl leading-snug text-[var(--foreground)] sm:text-3xl" />
            ))}
          </div>
        </Section>

        <Section id="projects" align="right">
          <SectionLabel>Projects</SectionLabel>
          <ul className="space-y-12">
            {projects.map((project, i) => (
              <li key={project.title} className="grid gap-3 sm:grid-cols-[2.5rem_1fr]">
                <span className="pt-1 font-mono text-xs text-faint">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-2xl font-semibold text-[var(--foreground)] sm:text-3xl">{project.title}</h3>
                  <RevealText text={project.description} className="mt-2 text-lg leading-relaxed text-[var(--foreground)] sm:text-xl" />
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    {project.tech.map((t) => (
                      <span key={t} className="px-box px-3 py-1 font-mono text-[11px] uppercase text-muted">
                        {t}
                      </span>
                    ))}
                    {project.repo && <ProjectLink href={project.repo}>Code</ProjectLink>}
                    {project.live && <ProjectLink href={project.live}>Live site</ProjectLink>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="contact" stop={false} className="pb-40">
          <div className="text-center">
            <div data-trail-end className="mx-auto h-px w-px" />
            <div className="mt-10">
              <SectionLabel>Contact</SectionLabel>
            </div>
            <h2 className="text-4xl font-semibold text-[var(--foreground)] sm:text-6xl">{contactHeading.title}</h2>
            {contactHeading.subtitle && <p className="mx-auto mt-5 max-w-md text-lg text-muted">{contactHeading.subtitle}</p>}
            <ul className="mx-auto mt-12 flex max-w-md flex-col gap-4 text-left">
              {contactLinks.map(({ label, value, href, icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="px-box group flex items-center gap-4 px-5 py-4"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center bg-[var(--accent-2)]/15 text-[var(--accent-2)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-[var(--background)]">
                      <PixelIcon rows={icon} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-[11px] uppercase text-faint">{label}</span>
                      <span className="mt-0.5 block break-words text-base text-[var(--foreground)] sm:text-lg">{value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </main>

      <footer data-intro-hide className="relative z-10 pb-10 text-center font-mono text-[11px] uppercase text-faint">
        © {site.name}
      </footer>
    </>
  );
}

// Section labels warm up from dim purple to pink as the trail reaches them.
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mb-8 font-mono text-xs uppercase tracking-[0.2em]"
      style={{ color: "color-mix(in srgb, var(--accent) calc(var(--reach, 1) * 100%), #4a4170)" }}
    >
      {children}
    </p>
  );
}

function ProjectLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="px-btn px-3 py-1 font-mono text-[11px] uppercase">
      {children} ↗
    </a>
  );
}

function prettyUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
