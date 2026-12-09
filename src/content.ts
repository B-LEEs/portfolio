// Everything you see on the site lives here. Edit this file to change the text.
// Lines marked TODO are stand-ins waiting for your real details.

export const site = {
  // Shown at the top of the About section and in the footer.
  name: "Nathan Kimani",
  // What the browser tab says
  title: "Nathan Kimani",
  // TODO: what link previews (and search results) say about the site
  description: "Portfolio of Nathan Kimani: projects, background, and how to get in touch.",
};

// Each string is one paragraph. Words light up one by one as the visitor scrolls.
export const about: string[] = [
  "Hey, welcome to my page! I'm Nathan Kimani, a computer science freshman at the University of Illinois Urbana-Champaign. This site tells the story of my journey in computer science, which is only just beginning, and I'm glad you're here.",
  "Feel free to look around and get in touch through any of the contacts below. I look forward to seeing what lies ahead.",
];

export type Project = {
  title: string;
  description: string;
  tech: string[];
  // A screenshot in the public folder (16:10, like 1280x800), shown under the title. Leave out to hide it.
  image?: string;
  // Leave a link out if the project doesn't have one.
  repo?: string;
  live?: string;
};

// Add more projects by copying the block below.
export const projects: Project[] = [
  {
    title: "Project Tracker",
    description:
      "A project tracker I built with TypeScript and React to keep track of the things I want to get done, be it personal or work-related. I leaned towards a more interactive UI to make it fun to use, not just functional.",
    // Languages and tools used
    tech: ["TypeScript", "React"],
    image: "/projects/project-tracker.jpg",
    live: "https://pixel-project-bubbles.netlify.app/",
    // TODO: add repo: "https://github.com/..." if you want a Code button too
  },
];

// The heading at the end of the trail. Leave the subtitle as "" to hide it.
export const contactHeading = {
  title: "Get in touch!",
  subtitle: "",
};

// Leave a field as "" to hide it on the site.
export const contact = {
  email: "kimaninathan17@gmail.com",
  linkedin: "https://www.linkedin.com/in/nathan-kimani-69b59835a/",
  github: "https://github.com/Nathan-IMK",
};
