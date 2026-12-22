import {
  MAX_KEY_TOKENS,
  findEntry,
  isKnownKey,
  type SkillType,
  type TaxonomyEntry,
} from "./taxonomy.js";
import { containsExactCase, padded, tokenize } from "./text.js";

/**
 * Reads a job description and lists what it asks for, without an AI.
 *
 * Skills come from the taxonomy. Each is given a priority from where it
 * appears: under "Requirements" or next to "must" it is a must-have; under
 * "Nice to have" or "Preferred" it is optional. "MySQL or PostgreSQL" becomes
 * one requirement that either skill satisfies.
 */

export type Priority = "must" | "normal" | "nice";

/** One way to satisfy a requirement. */
export interface RequirementOption {
  name: string;
  keys: string[];
  exactCase: Map<string, string>;
}

export interface Requirement {
  /** Shown to the user: "React", or "MySQL or PostgreSQL". */
  name: string;
  type: SkillType | "phrase";
  priority: Priority;
  /** Any one of these satisfies the requirement. */
  options: RequirementOption[];
  /** How many lines of the job description mention it. */
  mentions: number;
}

export interface ExtractOptions {
  /**
   * Extra terms proposed by an AI for things the taxonomy does not know. Each
   * is kept only if it literally appears in the job description, so an AI can
   * add coverage but cannot invent a requirement.
   */
  candidates?: string[];
}

const RANK: Record<Priority, number> = { nice: 0, normal: 1, must: 2 };
const strongest = (a: Priority, b: Priority): Priority =>
  RANK[a] >= RANK[b] ? a : b;

const NICE_HEADING =
  /^(nice to have|good to have|preferred|bonus|plus points?|desirable|optional|added advantage|brownie points?)/;
const MUST_HEADING =
  /^(requirements?|must have|must haves|qualifications?|what we are looking for|what we re looking for|what you need|skills|skills required|required skills|key skills|essential|eligibility|who you are|you have|minimum qualifications?)/;
const NORMAL_HEADING =
  /^(responsibilit|key responsibilit|what you will do|what you ll do|your role|the role|about|role|duties|job description|overview|benefits|perks|we offer)/;

const NICE_INLINE =
  /\b(nice to have|good to have|preferred|bonus|a plus|optional|added advantage|exposure to)\b/i;
const MUST_INLINE =
  /\b(must|required|mandatory|essential|strong|proficien\w*|expert\w*|hands[- ]on)\b/i;

/** Words an AI likes to return as "keywords" that say nothing about fit. */
const GENERIC = new Set(
  `design implement develop build work team experience year degree role job
  company product feature customer user business skill ability knowledge
  understand good strong excellent candidate responsibility requirement
  deliver support maintain create write use help join grow learn fresher
  intern engineer developer analyst software application app web system
  solution project environment opportunity`.split(/\s+/),
);

function headingPriority(line: string): Priority | null {
  const cleaned = line.replace(/^[\s#*•\-–—\d.)]+/, "").trim();
  if (!cleaned) return null;
  const colon = cleaned.indexOf(":");
  const head = colon >= 0 ? cleaned.slice(0, colon) : cleaned;
  // A heading is short. A long line that merely starts with "About" is prose.
  if (head.split(/\s+/).length > 5) return null;
  if (colon < 0 && /[.,;]/.test(cleaned)) return null;

  const text = head.toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
  if (NICE_HEADING.test(text)) return "nice";
  if (MUST_HEADING.test(text)) return "must";
  if (NORMAL_HEADING.test(text)) return "normal";
  return null;
}

interface Hit {
  entry: TaxonomyEntry;
  start: number;
  end: number;
}

/** Longest match first, so "Spring Boot" is not also counted as "Spring". */
function scanLine(original: string, tokens: string[]): Hit[] {
  const hits: Hit[] = [];
  let i = 0;
  while (i < tokens.length) {
    let found: Hit | null = null;
    for (let n = Math.min(MAX_KEY_TOKENS, tokens.length - i); n >= 1; n--) {
      const key = tokens.slice(i, i + n).join(" ");
      const entry = findEntry(key);
      if (!entry) continue;
      const written = entry.exactCase.get(key);
      if (written && !containsExactCase(original, written)) continue;
      found = { entry, start: i, end: i + n };
      break;
    }
    if (found) {
      hits.push(found);
      i = found.end;
    } else {
      i++;
    }
  }
  return hits;
}

interface Tracked {
  entry: TaxonomyEntry;
  priority: Priority;
  mentions: number;
  order: number;
  /** Union-find parent, for "A or B" groups. */
  parent: string;
}

export function extractRequirements(
  jobDescription: string,
  options: ExtractOptions = {},
): Requirement[] {
  const tracked = new Map<string, Tracked>();
  const lines: { padded: string; priority: Priority }[] = [];
  let section: Priority = "normal";
  let seenContent = false;
  let order = 0;

  const root = (name: string): string => {
    let current = name;
    while (tracked.get(current)!.parent !== current) {
      current = tracked.get(current)!.parent;
    }
    return current;
  };

  for (const original of jobDescription.split(/\r?\n/)) {
    if (!original.trim()) continue;
    const heading = headingPriority(original);
    if (heading) section = heading;

    let priority: Priority = section;
    if (NICE_INLINE.test(original)) priority = "nice";
    else if (MUST_INLINE.test(original)) priority = "must";
    // The first line is the job title: what it names is what the job is.
    if (!seenContent) priority = "must";
    seenContent = true;

    const tokens = tokenize(original);
    lines.push({ padded: padded(tokens), priority });

    const hits = scanLine(original, tokens);
    const seenOnLine = new Set<string>();
    for (const hit of hits) {
      const { name } = hit.entry;
      const existing = tracked.get(name);
      if (existing) {
        existing.priority = strongest(existing.priority, priority);
        if (!seenOnLine.has(name)) existing.mentions++;
      } else {
        tracked.set(name, {
          entry: hit.entry,
          priority,
          mentions: 1,
          order: order++,
          parent: name,
        });
      }
      seenOnLine.add(name);
    }

    // "MySQL or PostgreSQL": the employer accepts either.
    for (let h = 0; h + 1 < hits.length; h++) {
      const a = hits[h];
      const b = hits[h + 1];
      if (b.start === a.end + 1 && tokens[a.end] === "or") {
        const ra = root(a.entry.name);
        const rb = root(b.entry.name);
        if (ra !== rb) tracked.get(rb)!.parent = ra;
      }
    }
  }

  const groups = new Map<string, Tracked[]>();
  for (const [name, item] of tracked) {
    const key = root(name);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const requirements: (Requirement & { order: number })[] = [];
  for (const members of groups.values()) {
    const sorted = [...members].sort((a, b) => a.order - b.order);
    requirements.push({
      name: sorted.map((m) => m.entry.name).join(" or "),
      // A group is a hard requirement if any way of meeting it is.
      type: sorted.some((m) => m.entry.type === "hard") ? "hard" : "soft",
      priority: sorted.reduce<Priority>((p, m) => strongest(p, m.priority), "nice"),
      options: sorted.map((m) => ({
        name: m.entry.name,
        keys: m.entry.keys,
        exactCase: m.entry.exactCase,
      })),
      mentions: sorted.reduce((sum, m) => sum + m.mentions, 0),
      order: sorted[0].order,
    });
  }

  const covered = new Set(
    requirements.flatMap((r) => r.options.flatMap((o) => o.keys)),
  );
  for (const candidate of options.candidates ?? []) {
    const tokens = tokenize(candidate);
    if (tokens.length === 0 || tokens.length > 5) continue;
    const key = tokens.join(" ");
    if (covered.has(key) || isKnownKey(key)) continue;
    if (tokens.every((t) => GENERIC.has(t) || t.length < 2)) continue;

    const needle = padded(tokens);
    const mentions = lines.filter((line) => line.padded.includes(needle));
    if (mentions.length === 0) continue; // not in the job description: reject

    covered.add(key);
    requirements.push({
      name: candidate.trim(),
      type: "phrase",
      priority: mentions.reduce<Priority>((p, l) => strongest(p, l.priority), "nice"),
      options: [{ name: candidate.trim(), keys: [key], exactCase: new Map() }],
      mentions: mentions.length,
      order: order++,
    });
  }

  return requirements
    .sort((a, b) => RANK[b.priority] - RANK[a.priority] || a.order - b.order)
    .map(({ name, type, priority, options: opts, mentions }) => ({
      name,
      type,
      priority,
      options: opts,
      mentions,
    }));
}
