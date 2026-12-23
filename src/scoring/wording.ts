import { nameOf, optionList, type InstantCheck } from "./instantCheck.js";
import type { RequirementResult, ScorePart } from "./score.js";

/** What the free check and the editor say about a score. One place, so both say the same. */

export function bandOf(total: number): { id: "low" | "middle" | "high"; label: string } {
  if (total >= 70) return { id: "high", label: "Strong for this role" };
  if (total >= 40) return { id: "middle", label: "Getting there" };
  return { id: "low", label: "A lot to fix, so start small" };
}

/** Whole percentages that always add up to 100. */
export function toShares(weights: number[]): number[] {
  const all = weights.reduce((sum, w) => sum + w, 0);
  const edges = weights.map((_, i) => Math.round((weights.slice(0, i + 1).reduce((a, b) => a + b, 0) / all) * 100));
  return edges.map((edge, i) => edge - (edges[i - 1] ?? 0));
}

export const PART_LABELS: Record<ScorePart["id"], string> = {
  keywords: "Skills this role asks for",
  bullets: "How you describe your work",
  completeness: "Contact details and sections",
};

export const SKILL_GROUPS: {
  id: keyof InstantCheck["skills"];
  title: string;
  note: string;
  label: (skill: RequirementResult) => string;
}[] = [
  { id: "shown", title: "Shown in your work", note: "You named these in a project or a job.", label: nameOf },
  { id: "listed", title: "Only listed", note: "An interviewer will ask where you used these.", label: nameOf },
  {
    id: "misspelled",
    title: "Check the spelling",
    note: "A search for the right name won't find these.",
    label: (skill) => `${skill.typo} → ${nameOf(skill)}`,
  },
  { id: "missing", title: "Not found", note: "Add one only if you have really used it.", label: optionList },
];

export const hasSkills = ({ skills }: InstantCheck): boolean => Object.values(skills).some((group) => group.length > 0);

export const NO_SKILLS_NOTE =
  "We didn't recognise any skills in this job post, so the score only covers how your resume is written.";

export const cappedNote = (total: number) =>
  `Held at ${total}: most of the must-have skills for this role aren't in your resume.`;

/** `roleLabel` is null for a job post the person pasted. */
export const comparedWith = (roleLabel: string | null) =>
  `Compared with ${roleLabel ? "what fresher posts for this role usually ask for" : "the job post you pasted"}. This is our own score, not any company's.`;
