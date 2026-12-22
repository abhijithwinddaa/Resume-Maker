import { optionList, type Fix, type InstantCheck } from "../scoring/instantCheck";
import type { RequirementResult } from "../scoring/score";

/* Builds the result. Resume text is only ever set as text, never as HTML. */

type Child = Node | string | null | false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  for (const child of children) if (child) node.append(child);
  return node;
}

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

const PART_LABELS: Record<string, string> = {
  keywords: "Skills this role asks for",
  bullets: "How you describe your work",
  completeness: "Contact details and sections",
};

function ring(total: number): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("aria-hidden", "true");
  for (const kind of ["track", "value"]) {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    for (const [name, value] of Object.entries({ cx: "60", cy: "60", r: "52", class: `ck-ring-${kind}`, pathLength: "100" }))
      circle.setAttribute(name, value);
    if (kind === "value") circle.setAttribute("stroke-dasharray", `${total} 100`);
    svg.append(circle);
  }
  return svg;
}

function fixCard(fix: Fix): HTMLElement {
  return el(
    "li",
    { class: "ck-fix", "data-fix": fix.kind },
    el(
      "div",
      { class: "ck-fix-head" },
      el("h4", {}, fix.title),
      fix.points > 0 && el("span", { class: "ck-points" }, `up to +${fix.points}`),
    ),
    !!fix.names?.length && el("ul", { class: "ck-chips" }, ...fix.names.map((name) => el("li", {}, name))),
    !!fix.quote && el("blockquote", {}, fix.quote),
    el("p", {}, fix.detail),
  );
}

function skillGroup(
  kind: string,
  title: string,
  note: string,
  skills: RequirementResult[],
  nameOf: (skill: RequirementResult) => string,
): HTMLElement | null {
  if (skills.length === 0) return null;
  return el(
    "div",
    { class: `ck-group ck-group-${kind}` },
    el("h4", {}, `${title} (${skills.length})`),
    el("p", {}, note),
    el(
      "ul",
      { class: "ck-chips" },
      ...skills.map((skill) =>
        el("li", {}, nameOf(skill), skill.priority === "nice" && el("small", {}, " optional")),
      ),
    ),
  );
}

export interface ResultOptions {
  check: InstantCheck;
  /** "Java developer", or null for a pasted job post. */
  roleLabel: string | null;
  foundSections: boolean;
  continueHref: string;
  continueNote: string;
  /** The role picker shown inside the result, so people can compare roles. */
  picker: HTMLElement;
}

export function renderResult({ check, roleLabel, foundSections, continueHref, continueNote, picker }: ResultOptions): DocumentFragment {
  const band = bandOf(check.total);
  const { shown, listed, misspelled, missing } = check.skills;
  const hasSkills = shown.length + listed.length + misspelled.length + missing.length > 0;
  const written = (skill: RequirementResult) => skill.via ?? skill.name;

  const fragment = document.createDocumentFragment();
  fragment.append(
    el(
      "div",
      { class: `ck-score ck-score-${band.id}` },
      el("div", { class: "ck-ring" }, ring(check.total), el("strong", { "data-total": "" }, String(check.total))),
      el(
        "div",
        {},
        el("h2", { id: "ck-result-title", tabindex: "-1" }, `${check.total} out of 100`),
        el("p", { class: "ck-band" }, band.label),
        picker,
      ),
    ),
    el(
      "p",
      { class: "ck-note" },
      roleLabel
        ? "Compared with what fresher posts for this role usually ask for. This is our own score, not any company's."
        : "Compared with the job post you pasted. This is our own score, not any company's.",
    ),
  );
  if (!hasSkills) {
    fragment.append(
      el("p", { class: "ck-warn" }, "We didn't recognise any skills in this job post, so the score only covers how your resume is written."),
    );
  }
  if (!foundSections) {
    fragment.append(
      el("p", { class: "ck-warn" }, "We couldn't find headings like Skills or Projects, so this score may be off."),
    );
  }
  if (check.capped) {
    fragment.append(
      el("p", { class: "ck-warn" }, `Held at ${check.total}: most of the must-have skills for this role aren't in your resume.`),
    );
  }

  fragment.append(el("h3", {}, "Fix these first"));
  fragment.append(
    check.fixes.length > 0
      ? el("ol", { class: "ck-fixes" }, ...check.fixes.map(fixCard))
      : el("p", {}, "Nothing big to fix for this role. Try the exact job post you want to apply for."),
  );

  fragment.append(
    el(
      "div",
      { class: "ck-next" },
      el("a", { class: "btn btn-primary btn-lg", href: continueHref, "data-continue": "" }, "Fix it in the editor"),
      el("p", {}, continueNote),
    ),
  );

  if (hasSkills) {
    fragment.append(el("h3", {}, "Skills for this role"));
    for (const group of [
      skillGroup("shown", "Shown in your work", "You named these in a project or a job.", shown, written),
      skillGroup("listed", "Only listed", "An interviewer will ask where you used these.", listed, written),
      skillGroup(
        "misspelled",
        "Check the spelling",
        "A search for the right name won't find these.",
        misspelled,
        (skill) => `${skill.typo} → ${written(skill)}`,
      ),
      skillGroup("missing", "Not found", "Add one only if you have really used it.", missing, optionList),
    ])
      if (group) fragment.append(group);
  }

  const shares = toShares(check.parts.map((part) => part.weight));
  fragment.append(
    el("h3", {}, "Where the score comes from"),
    el(
      "ul",
      { class: "ck-parts" },
      ...check.parts.map((part, i) =>
        el(
          "li",
          {},
          el(
            "div",
            { class: "ck-part-head" },
            el("span", {}, `${PART_LABELS[part.id]} `, el("small", {}, `counts for ${shares[i]}%`)),
            el("b", {}, `${part.score}/100`),
          ),
          el("div", { class: "ck-bar", "aria-hidden": "true" }, el("i", { style: `width:${part.score}%` })),
        ),
      ),
    ),
  );
  return fragment;
}
