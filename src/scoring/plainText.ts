import { analyzeBullet } from "../utils/bulletCoach.js";
import { collectEvidence, type EvidenceText, type ResumeEvidence } from "./evidence.js";

/**
 * Reads a resume from plain text, line by line, without an AI. It only has to
 * be good enough to score: which section a line is in, which lines describe
 * work, and whether contact details are there.
 */

export type SectionName =
  | "top"
  | "summary"
  | "skills"
  | "projects"
  | "experience"
  | "activities"
  | "education"
  | "certificates"
  | "other";

export interface PlainResume {
  words: number;
  /** Sections with a heading we recognised, in order. */
  sections: SectionName[];
  /** Lines about what the person did, with wrapped lines joined again. */
  workLines: string[];
  hasEmail: boolean;
  hasPhone: boolean;
  /** LinkedIn, GitHub or a portfolio. */
  hasProfile: boolean;
  evidence: ResumeEvidence;
}

/** Below this there is no text to read: usually a scan or a design export. */
export const MIN_READABLE_WORDS = 40;

/*
 * Headings are compared as bare letters, so "TECHNICAL SKILLS:", "Technical
 * Skills" and a letter-spaced "T E C H N I C A L  S K I L L S" are the same.
 */
const HEADINGS: [SectionName, RegExp][] = [
  ["summary", /^(professional|career|personal|profile|executive|my)*(summary|objectives?|profile|about(me)?)$/],
  [
    "skills",
    /^(technical|key|core|it|computer|professional|hard|soft|my|relevant|programming|technology)*(skills?(sets?|summary)?|expertise|competenc(y|ies)|proficienc(y|ies)|technologies|languages(?=.)|techstack|tools)((and)?(tools?|technologies|skills?|interests|abilities|frameworks|expertise|competencies))*$/,
  ],
  ["skills", /^programminglanguages$/],
  [
    "projects",
    /^(academic|personal|key|major|minor|mini|college|final|year|relevant|technical|selected|notable|self|side|course|live|and)*projects?(work|details|undertaken|experience|completed|done)*$/,
  ],
  [
    "experience",
    /^(work|professional|industrial|industry|relevant|employment|job|my|internships?|training|practical|and)*(experiences?|employment|workhistory|employmenthistory|careerhistory|internships?|trainings?)(details|and|internships?|trainings?|projects?)*$/,
  ],
  [
    "activities",
    /^(key|academic|my|awards?|honou?rs?|and|extra|co|curricular|positions?|of)*(achievements?|awards?|honou?rs?|accomplishments?|activities|responsibilit(y|ies)|leadership|volunteer(ing|work|experience)?|hackathons?|participations?)(and|awards?|achievements?|activities|recognition|experience|honou?rs?|leadership)*$/,
  ],
  [
    "education",
    /^(education(al)?|academics?|scholastic)(and)?(background|qualifications?|details|profile|records?|history|credentials|training)*$/,
  ],
  ["education", /^qualifications?$/],
  [
    "certificates",
    /^(professional|online|and|relevant)*(certifications?|certificates?|courses?|licen[sc]es?|coursework)(and|certifications?|certificates?|courses?|trainings?|licen[sc]es?|workshops?|completed)*$/,
  ],
  [
    "other",
    /^(languages?(known|spoken)?|hobbies|interests?|hobbiesandinterests|interestsandhobbies|declaration|references?|personal(details|information|profile|skills|strengths)|strengths?(andweaknesses)?|contact(me|details|information|info)?|links|socials?|publications?|workshops?(attended)?)$/,
  ],
];

const WORK_SECTIONS = new Set<SectionName>(["projects", "experience", "activities"]);

/** "Tech stack: React, Node" inside a project names tools; it is not a heading. */
const STACK_LABEL =
  /^(?:tech(?:nical|nology)?(?:\s*stack)?(?:\s*used)?|technologies(?:\s*used)?|tools?(?:\s*(?:used|and|&|\/)\s*\w*)*|languages?(?:\s*used)?|frameworks?(?:\s*used)?|skills?\s*used|built with|environment|platform|stack)\s*[:\-–|]\s*(?=\S)/i;

const BULLET =
  /^\s*(?:[•●▪■◦○‣⁃∙➢➤►▶✓✔★◆❖»>*·–—-]|[\uE000-\uF8FF]|o(?=\s+[A-Z])|\(?\d{1,2}[.)](?=\s))\s*/;

const DATE =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s*'?\d{2,4}|(?:19|20)\d\d\s*(?:-|–|—|to)\s*(?:(?:19|20)?\d\d|present|current|now|ongoing)|present|ongoing)\b/i;

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE =
  /(?:\+\d{1,3}[\s-]?)?(?:[6-9]\d{4}[\s-]?\d{5}|\(?\d{3}\)?[\s-]?\d{3}[\s-]\d{4})(?!\d)|\+\d{1,3}(?:[\s-]?\d){8,12}/;
const PROFILE = /linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com|\.vercel\.app|\.netlify\.app|\.github\.io/i;

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);

function cleanLine(raw: string): string {
  const line = raw.replace(/\s+/g, " ").trim();
  // "S K I L L S": letters spread out for looks.
  return /^(?:[A-Za-z&] ){3,}[A-Za-z&]$/.test(line) ? line.replace(/ /g, "") : line;
}

function sectionFor(label: string): SectionName | null {
  if (words(label).length > 5 || label.length > 45) return null;
  const spelled = label.toLowerCase().replace(/&|\+|\//g, " and ");
  const whole = matchHeading(spelled);
  if (whole) return whole;
  // "Projects & Internships": two headings in one goes by the first.
  const parts = spelled.split(/\band\b/).map(matchHeading);
  return parts.length > 1 && parts.every(Boolean) ? parts[0] : null;
}

function matchHeading(label: string): SectionName | null {
  const letters = label.replace(/[^a-z]+/g, "");
  return (letters && HEADINGS.find(([, pattern]) => pattern.test(letters))?.[0]) || null;
}

/** Would someone, or some software, know this as a resume heading? */
export const isKnownHeading = (label: string): boolean => sectionFor(cleanLine(label)) !== null;

interface Heading {
  section: SectionName;
  /** Text after "Skills:" on the same line. */
  rest: string;
}

function readHeading(line: string, current: SectionName): Heading | null {
  const colon = line.indexOf(":");
  if (colon < 0 || colon === line.length - 1) {
    if (/[.,;]$/.test(line)) return null;
    const section = sectionFor(line);
    return section && { section, rest: "" };
  }
  // "Languages: Java, Python" under Skills, or "Tools: Git" in a project, is
  // a row of the section it is in.
  const isRowOf = current === "skills" || WORK_SECTIONS.has(current);
  if (isRowOf && STACK_LABEL.test(line)) return null;
  const section = sectionFor(line.slice(0, colon));
  return section && { section, rest: line.slice(colon + 1).trim() };
}

/** A project name, job title or date line, rather than a sentence. */
function looksLikeTitle(line: string): boolean {
  if (/\s[|–—]\s|\|/.test(line) || (DATE.test(line) && words(line).length <= 14)) return true;
  if (/[.;]$/.test(line)) return false;
  const all = words(line);
  if (all.length > 9) return false;
  const named = all.filter((word) => !/^(?:a|an|the|and|or|of|for|in|on|to|with|by|using|at|&|-)$/i.test(word));
  return named.length > 0 && named.filter((word) => /^[^a-z]/.test(word)).length / named.length >= 0.75;
}

const WEAK_OPENER = /^(?:made|worked|responsible|helped|did|used|involved|assisted|participated|got|handled)\b/i;

/** "Built…", "Worked on…": the start of a new point, not the rest of one. */
function startsPoint(line: string): boolean {
  return WEAK_OPENER.test(line) || analyzeBullet(line).checks.action.status === "pass";
}

const WRAPPED_LENGTH = 55;

/** Does `line` finish the sentence that `open` began on the line above? */
function continues(open: { last: string }, line: string): boolean {
  if (/^[a-z(&%]/.test(line)) return true;
  if (/[.!?:]$/.test(open.last)) return false;
  if (/(?:,|\b(?:and|or|with|using|in|for|of|to|the|a|by|from|on))$/i.test(open.last)) return true;
  return open.last.length >= WRAPPED_LENGTH && !looksLikeTitle(line) && !startsPoint(line);
}

export function readPlainResume(text: string, links: string[] = []): PlainResume {
  // NFKC turns the joined "ﬁ" and "ﬂ" that PDFs use back into letters.
  const rawLines = text.normalize("NFKC").split(/\r?\n/).map(cleanLine);

  const lines: { text: string; isBullet: boolean }[] = [];
  let looseMarker = false;
  for (const raw of rawLines) {
    if (!raw) continue;
    const marker = raw.match(BULLET);
    const body = marker ? raw.slice(marker[0].length).trim() : raw;
    if (!body) {
      looseMarker = true; // the marker sat on a line of its own
      continue;
    }
    lines.push({ text: body, isBullet: Boolean(marker) || looseMarker });
    looseMarker = false;
  }

  let section: SectionName = "top";
  const placed: { section: SectionName; text: string; isBullet: boolean }[] = [];
  const sections: SectionName[] = [];
  for (const line of lines) {
    const heading = readHeading(line.text, section);
    if (heading) {
      section = heading.section;
      if (!sections.includes(section)) sections.push(section);
      if (heading.rest) placed.push({ section, text: heading.rest, isBullet: false });
      continue;
    }
    placed.push({ section, ...line });
  }

  // Where a section uses markers, only marked lines are its points.
  const marked = new Set(placed.filter((line) => line.isBullet).map((line) => line.section));

  const texts: EvidenceText[] = [];
  const workLines: string[] = [];
  let open: { section: SectionName; text: string; last: string } | null = null;
  const close = () => {
    if (open) {
      workLines.push(open.text);
      texts.push({ kind: "bullet", text: open.text });
    }
    open = null;
  };

  for (const line of placed) {
    if (!WORK_SECTIONS.has(line.section)) {
      close();
      const isSummary = line.section === "summary" || line.section === "top";
      const kind = line.section === "skills" ? "skills" : isSummary ? "summary" : "other";
      texts.push({ kind, text: line.text });
      continue;
    }

    const current = open as { section: SectionName; text: string; last: string } | null;
    if (current && !line.isBullet && current.section === line.section && continues(current, line.text)) {
      open = { ...current, text: `${current.text} ${line.text}`, last: line.text };
      continue;
    }

    close();
    const stack = line.text.match(STACK_LABEL);
    if (stack) {
      texts.push({ kind: "project", text: line.text.slice(stack[0].length), isList: true });
      continue;
    }
    const isPoint = line.isBullet
      ? words(line.text).length >= 3 && (startsPoint(line.text) || !looksLikeTitle(line.text))
      : !marked.has(line.section) && words(line.text).length >= 5 && !looksLikeTitle(line.text);
    if (isPoint) open = { section: line.section, text: line.text, last: line.text };
    else texts.push({ kind: line.section === "projects" ? "project" : "other", text: line.text });
  }
  close();

  const everything = `${rawLines.join("\n")}\n${links.join("\n")}`;
  return {
    words: words(text).length,
    sections,
    workLines,
    hasEmail: EMAIL.test(everything),
    hasPhone: PHONE.test(everything),
    hasProfile: PROFILE.test(everything),
    evidence: collectEvidence(texts),
  };
}
