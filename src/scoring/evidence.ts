import type { ResumeData } from "../types/resume.js";
import type { Requirement } from "./extractRequirements.js";
import { isKnownKey } from "./taxonomy.js";
import { containsExactCase, escapeRegExp, isOneEditApart, padded, tokenize } from "./text.js";

/**
 * Where in the resume a skill shows up. A skill used in a bullet is stronger
 * evidence than the same word in a skills list, so it earns more credit. This
 * is also what makes keyword stuffing pointless.
 */
export type EvidenceKind = "bullet" | "project" | "skills" | "other" | "summary";

export const EVIDENCE_CREDIT: Record<EvidenceKind, number> = {
  bullet: 1,
  /** Named in a project's title or tech stack: used, but not explained. */
  project: 0.85,
  skills: 0.7,
  other: 0.7,
  summary: 0.6,
};

/** A misspelt skill is findable by a human but not by a keyword search. */
export const TYPO_CREDIT = 0.5;
const MIN_TYPO_LENGTH = 6;
/** Ordinary words one letter away from a skill: "string" is not "Spring". */
const NOT_TYPOS = new Set(
  tokenize("string strings sprint sprints testing docket postmen posture jupiter bootstrapped"),
);

interface Section {
  kind: EvidenceKind;
  /** A list of names, where "excel" is plainly the tool and not the verb. */
  isList: boolean;
  original: string;
  padded: string;
}

export interface ResumeEvidence {
  sections: Section[];
  /** Every distinct token in the resume, for typo detection. */
  tokens: Set<string>;
}

export interface EvidenceText {
  kind: EvidenceKind;
  text: string | undefined;
  isList?: boolean;
}

export function collectEvidence(texts: EvidenceText[]): ResumeEvidence {
  const sections: Section[] = [];
  const tokens = new Set<string>();
  for (const { kind, text, isList = kind === "skills" } of texts) {
    if (!text || !text.trim()) continue;
    const sectionTokens = tokenize(text);
    for (const token of sectionTokens) tokens.add(token);
    sections.push({ kind, isList, original: text, padded: padded(sectionTokens) });
  }
  return { sections, tokens };
}

export function buildEvidence(resume: ResumeData): ResumeEvidence {
  const texts: EvidenceText[] = [];
  const add = (kind: EvidenceKind, text: string | undefined, isList?: boolean) => {
    texts.push({ kind, text, isList });
  };

  add("summary", resume.summary);
  for (const skill of resume.skills) add("skills", skill.skills);

  if (resume.showExperience) {
    for (const job of resume.experience) {
      add("other", `${job.role} ${job.company}`);
      for (const bullet of job.bullets) add("bullet", bullet);
    }
  }
  for (const project of resume.projects) {
    add("project", project.title);
    add("project", project.techStack, true);
    for (const bullet of project.bullets) add("bullet", bullet);
  }
  for (const entry of resume.volunteer ?? []) {
    for (const bullet of entry.bullets) add("bullet", bullet);
  }
  for (const achievement of resume.achievements) add("bullet", achievement.text);
  for (const education of resume.education) add("other", education.degree);
  if (resume.showCertificates) {
    for (const certificate of resume.certificates) {
      add("other", `${certificate.name} ${certificate.description}`);
    }
  }

  return collectEvidence(texts);
}

export interface MatchResult {
  status: "matched" | "typo" | "missing";
  /** Strongest place the skill was found. */
  where: EvidenceKind | null;
  /** Which option satisfied an "A or B" requirement. */
  via: string | null;
  /** 0 to 1. */
  credit: number;
  /** The resume's misspelling, when status is "typo". */
  typo?: string;
}

/** The person's own spelling and capitals, so they can find the word again. */
function asWritten(token: string, { sections }: ResumeEvidence): string {
  const word = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(token)}[A-Za-z]*`, "i");
  for (const { original } of sections) {
    const found = word.exec(original);
    if (found) return found[0];
  }
  return token;
}

const MISSING: MatchResult = { status: "missing", where: null, via: null, credit: 0 };

export function matchRequirement(
  requirement: Requirement,
  evidence: ResumeEvidence,
): MatchResult {
  let best: MatchResult = MISSING;

  for (const option of requirement.options) {
    for (const key of option.keys) {
      const needle = ` ${key} `;
      const written = option.exactCase.get(key);
      for (const section of evidence.sections) {
        if (!section.padded.includes(needle)) continue;
        // In a skills list "excel" is plainly the tool. In a sentence it has
        // to be written as the name, or "excel at teamwork" would count.
        if (
          written &&
          !section.isList &&
          !containsExactCase(section.original, written)
        ) {
          continue;
        }
        const credit = EVIDENCE_CREDIT[section.kind];
        if (credit > best.credit) {
          best = { status: "matched", where: section.kind, via: option.name, credit };
        }
      }
    }
  }
  if (best.status === "matched") return best;

  for (const option of requirement.options) {
    for (const key of option.keys) {
      if (key.length < MIN_TYPO_LENGTH || !/^[a-z]+$/.test(key)) continue;
      for (const token of evidence.tokens) {
        if (token[0] !== key[0] || isKnownKey(token) || NOT_TYPOS.has(token)) continue;
        if (isOneEditApart(key, token)) {
          return {
            status: "typo",
            where: null,
            via: option.name,
            credit: TYPO_CREDIT,
            typo: asWritten(token, evidence),
          };
        }
      }
    }
  }
  return MISSING;
}
