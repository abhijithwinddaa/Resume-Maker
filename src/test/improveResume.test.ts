import { beforeEach, describe, expect, it, vi } from "vitest";
import { WEAK_IN_EDITOR } from "../scoring/fixtures/editorResumes";
import { findRole } from "../scoring/roles";
import { scoreResume } from "../scoring/scoreResume";
import type { ResumeData } from "../types/resume";

const post = vi.hoisted(() => vi.fn());
vi.mock("../utils/aiService", () => ({ postServerAIRequest: post }));

import { improveResume } from "../utils/improveResume";

const JOB = findRole("java-developer")!.post;
const score = (resume: ResumeData) => scoreResume(resume, JOB).total;

function withLines(...lines: string[]): ResumeData {
  return {
    ...WEAK_IN_EDITOR,
    projects: [
      { ...WEAK_IN_EDITOR.projects[0], bullets: lines.slice(0, 2) },
      { ...WEAK_IN_EDITOR.projects[1], bullets: lines.slice(2) },
    ],
  };
}
const BETTER = withLines(
  "Built the library website in Java",
  "Designed the SQL database for books and members",
  "Built an app for hostel complaints",
);
const WORSE = withLines("Website.", "Database.", "App.");
const answer = (resumeData: ResumeData) => post.mockResolvedValueOnce({ resumeData });

beforeEach(() => post.mockReset());

describe("improveResume", () => {
  it("returns the rewrite with the same score the screen will show", async () => {
    answer(BETTER);
    expect(await improveResume(WEAK_IN_EDITOR, JOB)).toEqual({ resume: BETTER, score: score(BETTER) });
    expect(score(BETTER)).toBeGreaterThan(score(WEAK_IN_EDITOR));
  });

  it("asks the AI once, and never for a score", async () => {
    answer(BETTER);
    await improveResume(WEAK_IN_EDITOR, JOB);
    expect(post).toHaveBeenCalledTimes(1);
    const [path, body] = post.mock.calls[0];
    expect(path).toBe("/api/optimize/rewrite");
    expect(body).toMatchObject({ mode: "jd", jobDescription: JOB, resumeData: WEAK_IN_EDITOR });
    expect(body).not.toHaveProperty("atsResult");
  });

  it("throws away a rewrite that scores lower", async () => {
    answer(WORSE);
    expect(await improveResume(WEAK_IN_EDITOR, JOB)).toEqual({ resume: WEAK_IN_EDITOR, score: score(WEAK_IN_EDITOR) });
  });

  it("reports a failure instead of calling the resume fine", async () => {
    post.mockRejectedValueOnce(new Error("The AI service is busy"));
    await expect(improveResume(WEAK_IN_EDITOR, JOB)).rejects.toThrow("The AI service is busy");
  });

  it("passes on the stop button", async () => {
    const { signal } = new AbortController();
    answer(BETTER);
    await improveResume(WEAK_IN_EDITOR, JOB, signal);
    expect(post.mock.calls[0][2]).toBe(signal);
  });

  it("works without a job", async () => {
    answer(BETTER);
    await improveResume(WEAK_IN_EDITOR, "");
    expect(post.mock.calls[0][1]).toMatchObject({ mode: "self" });
    expect(post.mock.calls[0][1]).not.toHaveProperty("jobDescription");
  });
});
