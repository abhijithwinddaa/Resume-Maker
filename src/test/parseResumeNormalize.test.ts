import { describe, expect, it } from "vitest";
import { normalizeParsedResume } from "../../api/parse/resume";
import { WEAK } from "../scoring/fixtures/plainResumes";
import type { ResumeData } from "../types/resume";

function parsed(overrides: Partial<ResumeData>): ResumeData {
  return {
    contact: {
      name: "",
      phone: "+91 81065 78716",
      email: "someone@example.com",
      linkedin: "",
      github: "",
      portfolio: "",
    },
    summary: "",
    education: [],
    experience: [],
    showExperience: true,
    projects: [],
    skills: [],
    achievements: [],
    certificates: [],
    showCertificates: false,
    sectionOrder: [],
    ...overrides,
  };
}

describe("normalizeParsedResume", () => {
  it("keeps a resume whose text had no name line, leaving the name to fill in", () => {
    // PDFs often render the name as an image or decorative text that text
    // extraction skips, so the text starts at the phone/email line.
    const result = normalizeParsedResume(
      parsed({
        summary: "Network Security Engineer with Palo Alto NGFW experience.",
        skills: [{ label: "Security", skills: "Palo Alto, Panorama, VPN" }],
      }),
    );

    expect(result.contact.name).toBe("");
    expect(result.contact.email).toBe("someone@example.com");
    expect(result.skills).toHaveLength(1);
  });

  describe("tech stacks", () => {
    const COPIED = "Java, Python, HTML, CSS, MS Excel, SQL";
    const project = (techStack: string) => ({ title: "Library", githubLink: "", liveLink: "", techStack, bullets: ["Worked on a library website."] });
    const stackFrom = (techStack: string, text: string) =>
      normalizeParsedResume(parsed({ projects: [project(techStack)] }), text).projects[0].techStack;

    it("doesn't copy the skills list into a project that never mentions it", () => {
      expect(stackFrom(COPIED, WEAK)).toBe("");
    });

    it.each([
      ["Library | React, NodeJS", "React, Node.js"],
      ["Library\nTech Stack: React, NodeJS", "React, Node.js"],
      ["Library\nTechnologies Used: React, NodeJS", "React, Node.js"],
      ["Library\n- Built with React and NodeJS for the college", "React, Node.js"],
    ])("keeps what the project says: %s", (projectText, techStack) => {
      const text = `Asha Rao\nSkills\nReact, NodeJS, Java\nProjects\n${projectText}\n- Worked on a library website.\nEducation\nB.Tech`;
      expect(stackFrom(`${techStack}, Java`, text)).toBe(techStack);
    });
  });

  it("puts an empty summary first, so one added later doesn't land at the bottom", () => {
    const skills = [{ label: "", skills: "SQL" }];
    const order = (summary: string) =>
      normalizeParsedResume(parsed({ summary, skills, sectionOrder: ["education", "skills", "summary"] })).sectionOrder;
    expect(order("")).toEqual(["summary", "education", "skills"]);
    expect(order("Analyst.")).toEqual(["education", "skills", "summary"]);
  });

  it("still rejects a parse that found no resume content at all", () => {
    expect(() =>
      normalizeParsedResume(
        parsed({ contact: { ...parsed({}).contact, phone: "", email: "" } }),
      ),
    ).toThrow(/could not find any resume content/i);
  });
});
