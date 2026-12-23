import { hardSkillsIn } from "../scoring/evidence.js";
import type { Experience, Project, ResumeData } from "../types/resume.js";
import { REDACTION_PLACEHOLDER } from "./aiRedaction.js";
import {
  filterGroundedList,
  knownTerms,
  knownTermsFromText,
  resumeContentText,
  ungroundedTerms,
} from "./groundedTerms.js";

/**
 * Deterministic check that an AI rewrite did not invent facts.
 *
 * Optimizer prompts ask for quantified impact and keyword coverage, and models
 * fill the gap with plausible numbers ("reduced costs by 20%", "6+ years") and
 * tools ("Jest", "Kubernetes") the candidate never claimed — exactly what fails
 * them in an interview. A line about one job or project may only use the
 * numbers, tools and skills that same job or project already mentions: a skill
 * that is only listed says nothing about where it was used. Text that adds
 * anything else falls back to the original wording.
 */

const NUMBER_PATTERN = /\d+(?:[.,]\d+)*/g;

export function numbersIn(text: string): string[] {
  return (text.match(NUMBER_PATTERN) || []).map((n) => n.replace(/,/g, ""));
}

interface Known {
  numbers: Set<string>;
  terms: Set<string>;
  /** Skills by name. Catches the ones written like ordinary words: "pandas". */
  skills: Set<string>;
  /** Job-description keywords the original resume never mentions. */
  missingPhrases: RegExp[];
}

const inSentence = (text: string) => ({ kind: "other" as const, text });
const inList = (text: string) => ({ kind: "skills" as const, text });

/** What one job or project says about itself. */
function knownFromEntry(content: string[], techStack: string, labels: string[], missingPhrases: RegExp[]): Known {
  return {
    numbers: new Set(numbersIn([...content, techStack].join("\n"))),
    terms: knownTermsFromText([...content, techStack, ...labels]),
    skills: hardSkillsIn([...[...content, ...labels].map(inSentence), inList(techStack)]),
    missingPhrases,
  };
}

/** True when `text` adds a number, a tool or a skill its source never had. */
function isInvented(text: string, known: Known): boolean {
  // A scrub placeholder echoed back by the model must never reach the resume.
  if (REDACTION_PLACEHOLDER.test(text)) return true;
  if (numbersIn(text).some((n) => !known.numbers.has(n))) return true;
  if (known.missingPhrases.some((re) => re.test(text))) return true;
  if (ungroundedTerms(text, known.terms).length > 0) return true;
  return [...hardSkillsIn([inSentence(text)])].some((skill) => !known.skills.has(skill));
}

const norm = (s: string | undefined) =>
  (s || "").toLowerCase().replace(/\s+/g, " ").trim();

const SIMILAR_STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "using", "used",
  "was", "were", "has", "have", "had", "are", "our", "all", "its", "of", "to",
  "in", "on", "by", "as", "a", "an", "or",
]);

function stem(word: string): string {
  return word.replace(/(?:ing|ed|es|s)$/, "");
}

function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of norm(text).split(/[^a-z0-9+#.]+/)) {
    if (w.length < 3 || SIMILAR_STOP.has(w)) continue;
    out.add(stem(w));
  }
  return out;
}

function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.min(ta.size, tb.size);
}

const SIMILAR_THRESHOLD = 0.34;

// A bullet that says the candidate helped must not come back claiming they
// did it themselves ("Helped with testing" -> "Implemented unit tests"):
// models break the prompt's role rule often enough to need a hard check.
const SUPPORTING_ROLE = /^\s*(?:helped|assisted|supported|contributed|participated|collaborated|worked with|was part of|involved in)\b/i;
const KEEPS_SUPPORTING_ROLE = /\b(?:help|assist|support|contribut|partner|collaborat|participat|as part of|alongside|together with)/i;

function inflatesRole(bullet: string, original: string[]): string | null {
  const source = mostSimilar(bullet, original);
  if (!source || !SUPPORTING_ROLE.test(source)) return null;
  return KEEPS_SUPPORTING_ROLE.test(bullet) ? null : source;
}

function mostSimilar(text: string, candidates: string[]): string | null {
  let best: string | null = null;
  let bestScore = SIMILAR_THRESHOLD;
  for (const c of candidates) {
    const score = similarity(text, c);
    if (score >= bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Pair each rewritten entry with its original: first by identity (key), then
 * by a looser key, then by position — each original used at most once.
 * Returns, per rewritten entry, the index of its original (or -1).
 */
function matchEntries<T>(
  rewritten: T[],
  original: T[],
  keys: Array<(e: T) => string>,
): number[] {
  const used = new Set<number>();
  const result: number[] = rewritten.map(() => -1);
  for (const key of keys) {
    rewritten.forEach((entry, i) => {
      if (result[i] !== -1) return;
      const k = key(entry);
      if (!k) return;
      const j = original.findIndex((o, idx) => !used.has(idx) && key(o) === k);
      if (j !== -1) {
        result[i] = j;
        used.add(j);
      }
    });
  }
  rewritten.forEach((_, i) => {
    if (result[i] === -1 && i < original.length && !used.has(i)) {
      result[i] = i;
      used.add(i);
    }
  });
  return result;
}

const expKeys = [
  (e: Experience) => `${norm(e.company)}|${norm(e.role)}`,
  (e: Experience) => norm(e.company),
];
const projKeys = [(p: Project) => norm(p.title)];

/**
 * Keep each rewritten bullet unless it introduces an invented fact; then use
 * the most similar original bullet of the same entry, or drop it. Original
 * bullets the rewrite lost entirely are put back at the end.
 */
function guardBullets(
  rewritten: string[],
  original: string[],
  known: Known,
): string[] {
  const out: string[] = [];
  const push = (b: string) => {
    if (!out.some((o) => norm(o) === norm(b))) out.push(b);
  };
  for (const bullet of rewritten) {
    if (typeof bullet !== "string") continue;
    if (!isInvented(bullet, known)) {
      // A bullet that matches none of the entry's originals is new work the
      // candidate never described ("Designed responsive UI for…"): drop it.
      if (original.length > 0 && !mostSimilar(bullet, original)) continue;
      push(inflatesRole(bullet, original) ?? bullet);
      continue;
    }
    const fallback = mostSimilar(bullet, original);
    if (fallback) push(fallback);
  }
  // A truncated or over-eager rewrite can lose bullets: restore the missing.
  if (out.length < original.length) {
    for (const o of original) {
      if (out.length >= original.length) break;
      const represented = out.some(
        (b) => norm(b) === norm(o) || similarity(b, o) >= SIMILAR_THRESHOLD,
      );
      if (!represented) out.push(o);
    }
  }
  return out;
}

/** Each achievement is rewritten only from its own words, or left alone. */
function guardAchievements(
  rewritten: ResumeData,
  original: ResumeData,
  missingPhrases: RegExp[],
): ResumeData["achievements"] {
  if (!original.achievements) return original.achievements;
  const proposals = (rewritten.achievements || []).filter((a) => typeof a?.text === "string");
  return original.achievements.map((orig) => {
    const text = mostSimilar(orig.text || "", proposals.map((a) => a.text));
    if (!text || isInvented(text, knownFromEntry([orig.text], "", [], missingPhrases))) return orig;
    return { ...orig, text };
  });
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Lowercase job keywords ("responsive UI", "unit tests") slip past the term
 * check, which only sees tech-shaped tokens. A keyword the original resume
 * never mentions has no evidence behind it, so a rewrite may not add it.
 */
function missingPhrasePatterns(jobKeywords: string[], original: ResumeData): RegExp[] {
  const source = resumeContentText(original).join("\n").toLowerCase();
  return jobKeywords
    .map((k) => (typeof k === "string" ? k.trim().toLowerCase() : ""))
    .filter((k) => k.length >= 2 && !source.includes(k))
    .map((k) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(k)}($|[^a-z0-9])`, "i"));
}

export function revertInventedMetrics(
  rewritten: ResumeData,
  original: ResumeData,
  jobKeywords: string[] = [],
): ResumeData {
  const missingPhrases = missingPhrasePatterns(jobKeywords, original);
  // The summary and the skills list speak for the whole resume.
  const known: Known = {
    numbers: new Set(numbersIn(resumeContentText(original).join("\n"))),
    terms: knownTerms(original),
    skills: hardSkillsIn([
      ...resumeContentText(original).map(inSentence),
      ...(original.skills || []).map((s) => inList(s.skills || "")),
      ...(original.projects || []).map((p) => inList(p.techStack || "")),
    ]),
    missingPhrases,
  };

  const rewrittenExp = rewritten.experience || [];
  const originalExp = original.experience || [];
  const expMatch = matchEntries(rewrittenExp, originalExp, expKeys);
  const experience = rewrittenExp.flatMap((entry, i): Experience[] => {
    const orig = originalExp[expMatch[i]];
    if (!orig) return []; // a job the person never had
    const bullets = orig.bullets || [];
    return [
      {
        ...entry,
        id: orig.id ?? entry.id,
        role: orig.role,
        company: orig.company,
        dateRange: orig.dateRange,
        location: orig.location,
        bullets: guardBullets(
          entry.bullets || [],
          bullets,
          knownFromEntry(bullets, "", [orig.role || "", orig.company || ""], missingPhrases),
        ),
      },
    ];
  });
  originalExp.forEach((orig, j) => {
    if (!expMatch.includes(j)) experience.push(orig);
  });

  const rewrittenProj = rewritten.projects || [];
  const originalProj = original.projects || [];
  const projMatch = matchEntries(rewrittenProj, originalProj, projKeys);
  const projects = rewrittenProj.flatMap((entry, i): Project[] => {
    const orig = originalProj[projMatch[i]];
    if (!orig) return []; // a project the person never had
    const bullets = orig.bullets || [];
    const inProject = knownFromEntry([orig.title || "", ...bullets], orig.techStack || "", [], missingPhrases);
    return [
      {
        ...entry,
        id: orig.id ?? entry.id,
        title: orig.title,
        githubLink: orig.githubLink,
        liveLink: orig.liveLink,
        techStack: filterGroundedList(entry.techStack || "", inProject.terms) || orig.techStack || "",
        bullets: guardBullets(entry.bullets || [], bullets, inProject),
      },
    ];
  });
  originalProj.forEach((orig, j) => {
    if (!projMatch.includes(j)) projects.push(orig);
  });

  // Skills may be reordered or regrouped, but never gain an item.
  const skills = (rewritten.skills || [])
    .map((cat) => ({ ...cat, skills: filterGroundedList(cat.skills || "", known.terms) }))
    .filter((cat) => cat.skills);

  return {
    ...rewritten,
    summary: isInvented(rewritten.summary || "", known)
      ? original.summary
      : rewritten.summary,
    experience,
    projects,
    skills: skills.length ? skills : original.skills,
    achievements: guardAchievements(rewritten, original, missingPhrases),
  };
}
