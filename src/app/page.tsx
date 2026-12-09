import Image from "next/image";
import { PixelIcon, icons } from "@/components/PixelIcon";
import { RevealParagraphs, RevealText } from "@/components/RevealText";
import { Section, SectionLabel } from "@/components/Section";
import { Squiggle } from "@/components/Squiggle";
import { about, contact, contactHeading, projects, site, type Project } from "@/content";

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

        {/* Home: just the galaxy. The glowing dot is born in it. */}
        <Section id="home" stop={false}>
          <div data-trail-start className="mx-auto h-px w-px" />
        </Section>

        <Section id="about" align="left">
          <SectionLabel>About me</SectionLabel>
          <h1 className="pixel-shadow mb-6 text-[26px] font-bold leading-none text-[var(--foreground)]">{site.name}</h1>
          <RevealParagraphs
            paragraphs={about}
            className="space-y-5"
            paragraphClassName="text-base leading-relaxed text-[var(--foreground)]"
          />
        </Section>

        <Section id="projects" align="right">
          <SectionLabel>Projects</SectionLabel>
          <ul className="space-y-10">
            {projects.map((project, i) => (
              <li key={project.title} className="grid gap-2 sm:grid-cols-[2rem_1fr]">
                <span className="pt-0.5 font-mono text-[10px] text-faint">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-lg font-semibold text-[var(--foreground)]">{project.title}</h3>
                  {project.image && <ProjectShot project={project} />}
                  <RevealText text={project.description} className="mt-1.5 text-[15px] leading-relaxed text-muted" />
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    {project.tech.map((t) => (
                      <span key={t} className="px-box px-2.5 py-0.5 font-mono text-[10px] uppercase text-muted">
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
            <h2 className="text-[26px] font-semibold text-[var(--foreground)]">{contactHeading.title}</h2>
            {contactHeading.subtitle && <p className="mx-auto mt-3 max-w-sm text-base text-muted">{contactHeading.subtitle}</p>}
            <ul className="mx-auto mt-8 flex max-w-xs flex-col gap-3 text-left">
              {contactLinks.map(({ label, value, href, icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="px-box group flex items-center gap-3 px-4 py-3"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center bg-[var(--accent-2)]/15 text-[var(--accent-2)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-[var(--background)]">
                      <PixelIcon rows={icon} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-[9px] uppercase text-faint">{label}</span>
                      <span className="mt-0.5 block break-words text-sm text-[var(--foreground)]">{value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </main>

      <footer data-intro-hide className="relative z-10 pb-10 text-center font-mono text-[10px] uppercase text-faint">
        © {site.name}
      </footer>
    </>
  );
}

function ProjectShot({ project }: { project: Project }) {
  const shot = (
    <Image
      src={project.image!}
      alt={`Screenshot of ${project.title}`}
      width={1280}
      height={800}
      sizes="(min-width: 640px) 26rem, 90vw"
      className="block h-auto w-full"
    />
  );
  return project.live ? (
    <a href={project.live} target="_blank" rel="noreferrer" className="px-box mt-3 block overflow-hidden">
      {shot}
    </a>
  ) : (
    <div className="px-box mt-3 overflow-hidden">{shot}</div>
  );
}

function ProjectLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="px-btn inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-[10px] uppercase">
      {children}
      <PixelIcon rows={icons.arrow} pixel={1} />
    </a>
  );
}

function prettyUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
