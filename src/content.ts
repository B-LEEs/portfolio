// Everything you see on the site lives here. Edit this file to change the text.
// Lines marked TODO are stand-ins waiting for your real details.

export const site = {
  // Shown in the footer only.
  name: "Nathan Kimani",
  // TODO: what the browser tab says
  title: "Portfolio",
  // TODO: what link previews (and search results) say about the site
  description: "Portfolio of Nathan Kimani: projects, background, and how to get in touch.",
};

// Each string is one paragraph. Words light up one by one as the visitor scrolls.
export const about: string[] = [
  // TODO: replace with your own words
  "Write a few sentences here about who you are, what you study, and what kind of problems you like to work on.",
  "A second paragraph can cover what you are looking for next: internships, collaborations, or the things you are learning right now.",
];

export type Project = {
  title: string;
  description: string;
  tech: string[];
  // Leave a link out if the project doesn't have one.
  repo?: string;
  live?: string;
};

// TODO: replace these with your real projects
export const projects: Project[] = [
  {
    title: "Project one",
    description: "One or two sentences on what it does, who it's for, and the part you're proudest of.",
    tech: ["Language", "Framework"],
  },
  {
    title: "Project two",
    description: "One or two sentences on what it does, who it's for, and the part you're proudest of.",
    tech: ["Language", "Framework"],
  },
  {
    title: "Project three",
    description: "One or two sentences on what it does, who it's for, and the part you're proudest of.",
    tech: ["Language", "Framework"],
  },
];

// TODO: the heading and line at the end of the trail
export const contactHeading = {
  title: "Contact heading goes here",
  subtitle: "A short line inviting people to reach out.",
};

// Leave a field as "" to hide it on the site.
export const contact = {
  email: "", // TODO: e.g. "you@example.com"
  linkedin: "", // TODO: full URL, e.g. "https://www.linkedin.com/in/your-name"
  github: "https://github.com/B-LEEs",
  phone: "", // TODO: e.g. "+1 555 123 4567" (this will be public)
};
