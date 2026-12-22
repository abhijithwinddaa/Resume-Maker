import { describe, expect, it } from "vitest";
import { MIN_READABLE_WORDS, readPlainResume } from "../scoring/plainText";
import {
  AVERAGE,
  DESIGNED,
  NO_CONTACT_NO_PROJECTS,
  STRONG,
  TYPOS,
  WEAK,
} from "../scoring/fixtures/plainResumes";

describe("readPlainResume", () => {
  it("finds the sections of an ordinary resume", () => {
    expect(readPlainResume(WEAK).sections).toEqual(expect.arrayContaining(["education", "skills", "projects"]));
    expect(readPlainResume(STRONG).sections).toEqual(expect.arrayContaining(["summary", "experience", "projects"]));
  });

  it("reads headings drawn with spaces between the letters", () => {
    expect(readPlainResume(DESIGNED).sections).toEqual(expect.arrayContaining(["projects", "skills"]));
  });

  it("reads headings that share a line with their content", () => {
    const resume = readPlainResume(NO_CONTACT_NO_PROJECTS);
    expect(resume.sections).toEqual(expect.arrayContaining(["skills", "education"]));
    expect(resume.sections).not.toContain("projects");
    expect(resume.workLines).toEqual([]);
  });

  it("joins a line that wrapped onto the next one", () => {
    const line = readPlainResume(AVERAGE).workLines.find((l) => l.startsWith("Built a sales dashboard"));
    expect(line).toContain("so the owner could see which products sold best in each city");
  });

  it("doesn't count project titles or tool lists as work", () => {
    const { workLines } = readPlainResume(TYPOS);
    expect(workLines).toHaveLength(2);
    expect(workLines.join(" ")).not.toContain("Exam Timetable Generator");
    expect(readPlainResume(STRONG).workLines.join(" ")).not.toContain("Tech stack");
  });

  it("finds contact details, also when they are only links", () => {
    const average = readPlainResume(AVERAGE);
    expect([average.hasEmail, average.hasPhone, average.hasProfile]).toEqual([true, true, true]);
    const none = readPlainResume(NO_CONTACT_NO_PROJECTS);
    expect([none.hasEmail, none.hasPhone, none.hasProfile]).toEqual([false, false, false]);
    const linked = readPlainResume(NO_CONTACT_NO_PROJECTS, ["mailto:karan@example.com", "https://github.com/karan"]);
    expect([linked.hasEmail, linked.hasProfile]).toEqual([true, true]);
  });

  it("knows when there is too little to read", () => {
    expect(readPlainResume("Asha Rao\nPython").words).toBeLessThan(MIN_READABLE_WORDS);
    expect(readPlainResume("").words).toBe(0);
  });
});
