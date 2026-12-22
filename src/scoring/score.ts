import type { ResumeData } from "../types/resume.js";
import { analyzeBullet } from "../utils/bulletCoach.js";
import { calculateCompleteness } from "../utils/exportValidation.js";
import {
  buildEvidence,
  matchRequirement,
  type EvidenceKind,
  type MatchResult,
  type ResumeEvidence,
} from "./evidence.js";
import {
  extractRequirements,
  type ExtractOptions,
  type Priority,
  type Requirement,
} from "./extractRequirements.js";

/**
 * The job match score, computed entirely in code. Same resume and job
 * description in, same number out, and every point traces back to a
 * requirement, a bullet or a missing field.
 */

export const PRIORITY_WEIGHT: Record<Priority, number> = { must: 3, normal: 2, nice: 1 };
/** Soft skills are rarely searched for and cannot be proven by a keyword. */
export const SOFT_SKILL_WEIGHT = 0.5;

/** Share of the total for each part. Parts that do not apply are left out. */
export const PART_WEIGHT = { keywords: 50, bullets: 20, completeness: 10 } as const;

/** Missing most must-haves limits the total, however polished the rest is. */
export const MUST_COVERAGE_FLOOR = 0.5;
export const CAPPED_TOTAL = 60;

export interface RequirementResult {
  name: string;
  type: Requirement["type"];
  priority: Priority;
  status: MatchResult["status"];
  where: EvidenceKind | null;
  via: string | null;
  credit: number;
  weight: number;
  typo?: string;
}

export interface ScorePart {
  id: keyof typeof PART_WEIGHT;
  label: string;
  weight: number;
  /** 0 to 100. */
  score: number;
}

export interface MatchScore {
  /** 0 to 100. */
  total: number;
  /** True when the must-have cap lowered the total. */
  capped: boolean;
  /** Share of must-have skills covered, 0 to 1. Null when the job names none. */
  mustCoverage: number | null;
  parts: ScorePart[];
  requirements: RequirementResult[];
}

function requirementWeight(requirement: Requirement): number {
  return requirement.type === "soft"
    ? SOFT_SKILL_WEIGHT
    : PRIORITY_WEIGHT[requirement.priority];
}

function bulletQuality(resume: ResumeData): number {
  const bullets = [
    ...(resume.showExperience ? resume.experience : []).flatMap((e) => e.bullets),
    ...resume.projects.flatMap((p) => p.bullets),
  ].filter((bullet) => bullet.trim());
  if (bullets.length === 0) return 0;
  const total = bullets.reduce((sum, bullet) => sum + analyzeBullet(bullet).score, 0);
  return (total / (bullets.length * 3)) * 100;
}

export function matchRequirements(
  requirements: Requirement[],
  evidence: ResumeEvidence,
): RequirementResult[] {
  return requirements.map((requirement) => {
    const match = matchRequirement(requirement, evidence);
    return {
      name: requirement.name,
      type: requirement.type,
      priority: requirement.priority,
      status: match.status,
      where: match.where,
      via: match.via,
      credit: match.credit,
      weight: requirementWeight(requirement),
      ...(match.typo ? { typo: match.typo } : {}),
    };
  });
}

export function scoreMatch(
  resume: ResumeData,
  jobDescription: string,
  options: ExtractOptions = {},
): MatchScore {
  return combineScore(
    matchRequirements(
      extractRequirements(jobDescription, options),
      buildEvidence(resume),
    ),
    bulletQuality(resume),
    calculateCompleteness(resume).percentage,
  );
}

/** Puts the parts together. `bullets` and `completeness` are 0 to 100. */
export function combineScore(
  requirements: RequirementResult[],
  bullets: number,
  completeness: number,
): MatchScore {
  const parts: ScorePart[] = [];
  const totalWeight = requirements.reduce((sum, r) => sum + r.weight, 0);
  if (totalWeight > 0) {
    const earned = requirements.reduce((sum, r) => sum + r.weight * r.credit, 0);
    parts.push({
      id: "keywords",
      label: "Keyword coverage",
      weight: PART_WEIGHT.keywords,
      score: (earned / totalWeight) * 100,
    });
  }
  parts.push(
    {
      id: "bullets",
      label: "Bullet quality",
      weight: PART_WEIGHT.bullets,
      score: bullets,
    },
    {
      id: "completeness",
      label: "Completeness",
      weight: PART_WEIGHT.completeness,
      score: completeness,
    },
  );

  const mustHaves = requirements.filter(
    (r) => r.priority === "must" && r.type !== "soft",
  );
  const mustCoverage =
    mustHaves.length > 0
      ? mustHaves.reduce((sum, r) => sum + r.credit, 0) / mustHaves.length
      : null;

  const partWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  const uncapped = Math.round(
    parts.reduce((sum, part) => sum + part.weight * part.score, 0) / partWeight,
  );
  const capped =
    mustCoverage !== null &&
    mustCoverage < MUST_COVERAGE_FLOOR &&
    uncapped > CAPPED_TOTAL;

  return {
    total: capped ? CAPPED_TOTAL : uncapped,
    capped,
    mustCoverage,
    parts: parts.map((part) => ({ ...part, score: Math.round(part.score) })),
    requirements,
  };
}
