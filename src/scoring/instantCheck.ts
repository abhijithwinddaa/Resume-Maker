import { analyzeBullet } from "../utils/bulletCoach.js";
import { extractRequirements } from "./extractRequirements.js";
import type { PlainResume } from "./plainText.js";
import {
  combineScore,
  matchRequirements,
  type MatchScore,
  type RequirementResult,
} from "./score.js";

/**
 * The score, and the few fixes that would move it most. The free check and the
 * editor both use it, so a resume gets one number everywhere. Computed in
 * code, on the device. The points on a fix are measured by scoring the resume
 * again as if it were done.
 */

export type FixKind = "contact" | "heading" | "missing" | "typo" | "listed" | "line" | "no-work" | "basics";

export interface Fix {
  kind: FixKind;
  title: string;
  detail: string;
  /** Skills the fix is about, one entry each. */
  names?: string[];
  /** The person's own line, when the fix is about one. */
  quote?: string;
  points: number;
}

export interface InstantCheck extends MatchScore {
  fixes: Fix[];
  /** Hard skills only, grouped by how well the resume backs them up. */
  skills: Record<"shown" | "listed" | "misspelled" | "missing", RequirementResult[]>;
}

export const MAX_FIXES = 3;
const MAX_NAMED = 3;
/** What a clear rewrite scores out of 3: action and scope, result in words. */
const REWRITTEN_LINE = 2.5;
const WEAK_LINE = 2;

const isShown = (r: RequirementResult) =>
  r.status === "matched" && (r.where === "bullet" || r.where === "project");

export function joinNames(names: string[], last = "and"): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${last} ${names[names.length - 1]}`;
}

/** Each skill that would do, when the post accepts any one of several. */
export const optionsOf = (r: RequirementResult) => r.name.split(" or ");

/** "MySQL, PostgreSQL or Oracle Database". */
export const optionList = (r: RequirementResult) => joinNames(optionsOf(r), "or");

/** What the resume calls it: "Tableau" when the post says "Power BI or Tableau". */
export const nameOf = (r: RequirementResult) => r.via ?? r.name;

/** A recruiter who can't reach you is the first problem, whatever it scores.
    A misspelled skill comes next: it takes one minute and looks careless. */
const urgency = (kind: FixKind) => (kind === "contact" ? 2 : kind === "typo" ? 1 : 0);

const percent = (scores: number[]) =>
  scores.length === 0 ? 0 : (scores.reduce((sum, s) => sum + s, 0) / (scores.length * 3)) * 100;

interface Basic {
  ok: boolean;
  title: string;
  detail: string;
}

function readBasics(resume: PlainResume): Basic[] {
  const has = (...names: PlainResume["sections"]) => names.some((n) => resume.sections.includes(n));
  return [
    { ok: resume.hasEmail, title: "", detail: "" },
    { ok: resume.hasPhone, title: "", detail: "" },
    {
      ok: resume.hasProfile,
      title: "Add a LinkedIn or GitHub link",
      detail: "We found none. It lets a recruiter see your work without asking.",
    },
    {
      ok: has("skills"),
      title: 'Add a section called "Skills"',
      detail: "We couldn't find one. A plain heading helps both software and people.",
    },
    {
      ok: has("projects", "experience"),
      title: 'Add a section called "Projects"',
      detail: "We found no projects or experience heading. College projects count.",
    },
    {
      ok: has("education"),
      title: 'Add a section called "Education"',
      detail: "We couldn't find your degree under a clear heading.",
    },
  ];
}

export function checkResume(resume: PlainResume, jobPost: string): InstantCheck {
  const requirements = matchRequirements(extractRequirements(jobPost), resume.evidence);
  const lineScores = resume.workLines.map((line) => analyzeBullet(line).score);
  const basics = readBasics(resume);
  const basicsScore = (list: { ok: boolean }[]) =>
    (list.filter((item) => item.ok).length / list.length) * 100;

  const score = combineScore(requirements, percent(lineScores), basicsScore(basics));
  const pointsIf = (change: {
    requirements?: RequirementResult[];
    lines?: number[];
    basics?: { ok: boolean }[];
  }) =>
    combineScore(
      change.requirements ?? requirements,
      percent(change.lines ?? lineScores),
      basicsScore(change.basics ?? basics),
    ).total - score.total;
  const pointsIfCredited = (names: Set<string>, credit: number) =>
    pointsIf({
      requirements: requirements.map((r) =>
        names.has(r.name) ? { ...r, status: "matched" as const, credit: Math.max(r.credit, credit) } : r,
      ),
    });

  const hard = requirements.filter((r) => r.type !== "soft");
  const byWeight = (a: RequirementResult, b: RequirementResult) => b.weight - a.weight;
  const shown = hard.filter(isShown);
  const listed = hard.filter((r) => r.status === "matched" && !isShown(r)).sort(byWeight);
  const misspelled = hard.filter((r) => r.status === "typo").sort(byWeight);
  const missing = hard.filter((r) => r.status === "missing").sort(byWeight);

  const fixes: Fix[] = [];

  const noContact = [...(resume.hasEmail ? [] : ["email"]), ...(resume.hasPhone ? [] : ["phone number"])];
  if (noContact.length > 0) {
    fixes.push({
      kind: "contact",
      title: `We couldn't find your ${joinNames(noContact)}`,
      detail: "Write it as normal text near the top, not as a picture or an icon. Otherwise nobody can call you.",
      points: pointsIf({ basics: basics.map((item, i) => (i < 2 ? { ok: true } : item)) }),
    });
  }

  const wanted = missing.filter((r) => r.priority !== "nice").slice(0, MAX_NAMED);
  if (wanted.length > 0) {
    fixes.push({
      kind: "missing",
      title: wanted.length > 1 ? "These aren't in your resume" : "This isn't in your resume",
      names: wanted.map((r) => optionList(r)),
      detail:
        wanted.length > 1
          ? "If you've used any of them, say so in the line about that project. If you haven't, don't add them. Learn one first."
          : "If you've used it, say so in the line about that project. If you haven't, don't add it. Learn it first.",
      points: pointsIfCredited(new Set(wanted.map((r) => r.name)), 1),
    });
  }

  const typo = misspelled[0];
  if (typo) {
    fixes.push({
      kind: "typo",
      title: `"${typo.typo}" looks like a typing mistake`,
      detail: `Someone searching for ${nameOf(typo)} won't find you. Check the spelling.`,
      points: pointsIfCredited(new Set([typo.name]), 0.7),
    });
  }

  const unproven = listed.slice(0, MAX_NAMED);
  if (unproven.length > 0) {
    const many = unproven.length > 1;
    fixes.push({
      kind: "listed",
      title: many ? "You list these, but don't show where you used them" : "You list this, but don't show where you used it",
      names: unproven.map(nameOf),
      detail: many
        ? "Put each one in a project line: what you built with it. If you can't talk about one for two minutes, take it out."
        : "Put it in a project line: what you built with it. If you can't talk about it for two minutes, take it out.",
      points: pointsIfCredited(new Set(unproven.map((r) => r.name)), 1),
    });
  }

  if (lineScores.length === 0) {
    fixes.push({
      kind: "no-work",
      title: "Say what you did in each project",
      detail: "We found no lines about your work. Write one per project: Built [what] in [tools], used by [who].",
      points: pointsIf({ lines: [REWRITTEN_LINE] }),
    });
  } else {
    const weak = lineScores.filter((s) => s < WEAK_LINE).length;
    if (weak > 0) {
      const worst = lineScores.indexOf(Math.min(...lineScores));
      const { checks } = analyzeBullet(resume.workLines[worst]);
      const tips = [checks.action, checks.scope, checks.result]
        .filter((check) => check.status !== "pass" && check.tip)
        .map((check) => check.tip);
      fixes.push({
        kind: "line",
        title: weak > 1 ? `${weak} of your ${lineScores.length} lines need more detail. Start here:` : "Rewrite this line",
        quote: resume.workLines[worst],
        detail: tips.slice(0, 2).join(" "),
        points: pointsIf({ lines: lineScores.map((s) => Math.max(s, REWRITTEN_LINE)) }),
      });
    }
  }

  const gap = basics.findIndex((item, i) => i >= 2 && !item.ok);
  if (gap >= 0) {
    fixes.push({
      kind: "basics",
      title: basics[gap].title,
      detail: basics[gap].detail,
      points: pointsIf({ basics: basics.map((item, i) => (i === gap ? { ok: true } : item)) }),
    });
  }

  return {
    ...score,
    fixes: fixes
      .sort((a, b) => urgency(b.kind) - urgency(a.kind) || b.points - a.points)
      .slice(0, MAX_FIXES),
    skills: { shown, listed, misspelled, missing },
  };
}

/** Every skill the job asks for that the resume doesn't show, one name each. */
export const missingTerms = (check: InstantCheck): string[] =>
  check.requirements.filter((r) => r.status === "missing").flatMap(optionsOf);
