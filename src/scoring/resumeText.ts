import { DEFAULT_SECTION_LABELS, type ResumeData, type SectionKey } from "../types/resume.js";
import { pruneForExport, sectionHasContent } from "../utils/exportData.js";
import { stripFormatting } from "../utils/formatTokens.js";

/**
 * The words on the finished resume, line by line, the way ResumeTemplate
 * prints them. The editor's resume is scored from this text, so it goes
 * through the same reader as an uploaded PDF and gets the same score.
 */

const join = (parts: (string | false)[], separator: string) =>
  parts.filter((part) => part && part.trim()).join(separator);

function sectionLines(data: ResumeData, key: SectionKey): string[] {
  const points = (bullets: string[]) => bullets.map((bullet) => `• ${bullet}`);
  switch (key) {
    case "summary":
      return [data.summary];
    case "education":
      return data.education.flatMap((e) => [join([e.university, e.yearRange], " "), join([e.degree, e.cgpa], " ")]);
    case "experience":
      return data.experience.flatMap((e) => [
        join([join([e.role, e.company], " — "), e.dateRange], " "),
        e.location,
        ...points(e.bullets),
      ]);
    case "projects":
      return data.projects.flatMap((p) => [
        join([p.title, !!p.githubLink && "Github", !!p.liveLink && "Live Demo"], " | "),
        p.techStack.trim() && `Tech Stack: ${p.techStack}`,
        ...points(p.bullets),
      ]);
    case "skills":
      return data.skills.map((s) => join([s.label, s.skills], ": "));
    case "achievements":
      return points(data.achievements.map((a) => a.text));
    case "certificates":
      return data.certificates.map((c) => join([c.name, c.description], " — "));
    default:
      return [];
  }
}

export const sectionLabel = (resume: ResumeData, key: SectionKey): string =>
  resume.sectionLabels?.[key]?.trim() || DEFAULT_SECTION_LABELS[key];

export function resumeToText(resume: ResumeData): string {
  const data = pruneForExport(resume);
  const { name, phone, email, linkedin, github, portfolio } = data.contact;
  return [
    name,
    join([phone, email, !!linkedin && "Linkedin", !!github && "Github", !!portfolio && "Portfolio"], " | "),
    ...data.sectionOrder
      .filter((key) => sectionHasContent(data, key))
      .flatMap((key) => [sectionLabel(data, key), ...sectionLines(data, key)]),
  ]
    .map((line) => stripFormatting(line).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
