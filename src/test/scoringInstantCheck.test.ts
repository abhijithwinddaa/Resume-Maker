import { describe, expect, it } from "vitest";
import { extractRequirements } from "../scoring/extractRequirements";
import {
  AVERAGE,
  DESIGNED,
  NO_CONTACT_NO_PROJECTS,
  STRONG,
  TYPOS,
  WEAK,
} from "../scoring/fixtures/plainResumes";
import { checkResume } from "../scoring/instantCheck";
import { readPlainResume } from "../scoring/plainText";
import { ROLES, findRole } from "../scoring/roles";

const check = (text: string, role: string) => checkResume(readPlainResume(text), findRole(role)!.post);

describe("ROLES", () => {
  it.each(ROLES.map((role) => [role.id, role] as const))("%s names skills the checker knows", (_id, role) => {
    const skills = extractRequirements(role.post).filter((r) => r.type !== "soft");
    expect(skills.length).toBeGreaterThanOrEqual(6);
    expect(skills.some((r) => r.priority === "must")).toBe(true);
  });

  it("have unique ids, and unknown ones are not found", () => {
    expect(new Set(ROLES.map((r) => r.id)).size).toBe(ROLES.length);
    expect(findRole("astronaut")).toBeUndefined();
    expect(findRole(null)).toBeUndefined();
  });
});

describe("checkResume", () => {
  it("puts a thin resume low, a fair one in the middle and a strong one high", () => {
    const [weak, average, strong] = [
      check(WEAK, "java-developer").total,
      check(AVERAGE, "data-analyst").total,
      check(STRONG, "web-developer").total,
    ];
    expect(weak).toBeLessThan(40);
    expect(average).toBeGreaterThan(weak + 15);
    expect(strong).toBeGreaterThan(average + 10);
  });

  it.each([
    ["data-analyst", AVERAGE],
    ["web-developer", STRONG],
    ["ui-ux-designer", DESIGNED],
    ["python-developer", TYPOS],
  ])("scores a %s resume best for its own role", (own, text) => {
    const others = ROLES.filter((r) => r.id !== own).map((r) => check(text, r.id).total);
    expect(check(text, own).total).toBeGreaterThanOrEqual(Math.max(...others));
  });

  it("gives the same answer every time", () => {
    expect(check(AVERAGE, "data-analyst")).toEqual(check(AVERAGE, "data-analyst"));
  });

  it("puts missing contact details first, and shows three fixes at most", () => {
    const { fixes } = check(NO_CONTACT_NO_PROJECTS, "java-developer");
    expect(fixes[0].kind).toBe("contact");
    expect(fixes[0].title).toContain("email and phone number");
    expect(fixes.length).toBeLessThanOrEqual(3);
  });

  it("asks for lines about work when there are none", () => {
    expect(check(NO_CONTACT_NO_PROJECTS, "java-developer").fixes.map((f) => f.kind)).toContain("no-work");
  });

  it("tells a listed skill from one used in a project", () => {
    const { skills } = check(NO_CONTACT_NO_PROJECTS, "java-developer");
    expect(skills.shown).toEqual([]);
    expect(skills.listed.map((r) => r.name).join(" ")).toContain("Java");
    expect(check(STRONG, "web-developer").skills.shown.length).toBeGreaterThan(3);
  });

  it("points out a misspelled skill", () => {
    const { fixes, skills } = check(
      TYPOS.replace("Built a timetable generator in Python", "Built a timetable generator"),
      "python-developer",
    );
    expect(fixes[0].kind).toBe("typo"); // contact details are fine, so it comes first
    expect(fixes[0].title).toContain('"Pyhton"');
    expect(skills.misspelled.map((r) => r.typo)).toContain("Pyhton");
    expect(skills.missing.map((r) => r.name)).not.toContain("Python");
  });

  it("doesn't take ordinary words for misspelled skills", () => {
    const text = `${WEAK}\n- Wrote string functions in the first sprint and kept a docket of every request`;
    const posts = [...ROLES.map((r) => r.post), "Tester\n\nRequirements:\n- TestNG\n- Selenium"];
    const typos = posts.flatMap((post) =>
      checkResume(readPlainResume(`${text}\n- Did manual testing of the page`), post).skills.misspelled.map((s) => s.typo),
    );
    expect(typos).toEqual([]);
  });

  it("never tells people to add a skill they haven't used", () => {
    const missing = ROLES.flatMap((r) => check(WEAK, r.id).fixes).filter((f) => f.kind === "missing");
    expect(missing.length).toBeGreaterThan(0);
    for (const fix of missing) expect(fix.detail).toMatch(/If you haven't, don't add/);
  });

  it("promises points that hold up once the fix is made", () => {
    const before = check(NO_CONTACT_NO_PROJECTS, "java-developer");
    const after = check(`karan@example.com +91 98765 43210\n${NO_CONTACT_NO_PROJECTS}`, "java-developer");
    expect(after.total - before.total).toBe(before.fixes[0].points);
  });

  it("still works for a job post that names no skills", () => {
    const result = checkResume(readPlainResume(STRONG), "We are hiring. Apply soon.");
    expect(result.skills).toEqual({ shown: [], listed: [], misspelled: [], missing: [] });
    expect(result.total).toBeGreaterThan(0);
  });
});
