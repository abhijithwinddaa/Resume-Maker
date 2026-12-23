import { describe, expect, it } from "vitest";
import { AVERAGE_IN_EDITOR, WEAK_IN_EDITOR } from "../scoring/fixtures/editorResumes";
import { missingTerms } from "../scoring/instantCheck";
import { findRole } from "../scoring/roles";
import { scoreResume } from "../scoring/scoreResume";
import type { ResumeData } from "../types/resume";
import { buildOptimizePrompt } from "../utils/optimizePrompt";
import { buildSelfOptimizePrompt } from "../utils/selfOptimizePrompt";

const POST = findRole("data-analyst")!.post;

function sectionOf(prompt: string, heading: string): string {
  return prompt.split(`## ${heading}`)[1].split("\n## ")[0];
}

describe("optimize prompts", () => {
  const forJob = scoreResume(WEAK_IN_EDITOR, POST);
  const forWriting = scoreResume(WEAK_IN_EDITOR, "");
  const jobPrompt = buildOptimizePrompt(WEAK_IN_EDITOR, POST, forJob, 1);
  const selfPrompt = buildSelfOptimizePrompt(WEAK_IN_EDITOR, forWriting, 1);

  it("gives the AI the score the person sees, not one of its own", () => {
    expect(jobPrompt).toContain(`scored **${forJob.total}/100**`);
    expect(selfPrompt).toContain(`got **${forWriting.total}/100**`);
  });

  it("includes the writing contract and what to improve", () => {
    for (const prompt of [jobPrompt, selfPrompt]) {
      expect(prompt).toContain("WRITING CONTRACT");
      expect(prompt).toContain("strong action verb -> what changed -> tool/context -> outcome");
      expect(prompt).toContain("may only use the tools, skills and numbers that same job or project already mentions");
      expect(prompt).toContain("results-driven");
      expect(sectionOf(prompt, "WHAT TO IMPROVE IN THE WRITING")).toMatch(/^- .+\[(WARNING|CRITICAL)\]/m);
    }
  });

  it("names the job's missing skills, and none when there is no job", () => {
    const missing = missingTerms(forJob);
    expect(missing.length).toBeGreaterThan(0);
    for (const name of missing) expect(sectionOf(jobPrompt, "NOT IN THE RESUME (NEVER ADD THESE, THE CANDIDATE DECIDES)")).toContain(name);
    expect(sectionOf(selfPrompt, "NOT IN THE RESUME (NEVER ADD THESE, THE CANDIDATE DECIDES)").trim()).toBe("none");
    expect(selfPrompt).toContain("There is NO specific job description");
  });

  it("doesn't call listed or misspelled skills missing", () => {
    const resume: ResumeData = {
      ...AVERAGE_IN_EDITOR,
      skills: [{ label: "", skills: "Pyhton, SQL" }],
    };
    const check = scoreResume(resume, POST);
    const prompt = buildOptimizePrompt(resume, POST, check, 1);
    expect(sectionOf(prompt, "MISSPELLED (LEAVE EXACTLY AS WRITTEN, THE CANDIDATE WILL CORRECT THEM)")).toMatch(/Pyhton/);
    expect(sectionOf(prompt, "NOT IN THE RESUME (NEVER ADD THESE, THE CANDIDATE DECIDES)")).not.toMatch(/SQL|Python/);
  });
});
