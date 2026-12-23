import { describe, expect, it } from "vitest";
import { createEmptyResume, type ResumeData } from "../types/resume";
import { scoreResume } from "../scoring/scoreResume";
import { buildOptimizePrompt } from "../utils/optimizePrompt";
import { buildSelfOptimizePrompt } from "../utils/selfOptimizePrompt";
import { finalizeOptimizedResume } from "../server/aiParsing";
import { redactContactForAI } from "../server/aiRedaction";

function resume(): ResumeData {
  return {
    ...createEmptyResume(),
    contact: {
      name: "Asha Rao",
      phone: "+91 98765 43210",
      email: "asha@example.com",
      linkedin: "https://linkedin.com/in/asha",
      github: "https://github.com/asha",
      portfolio: "https://asha.dev",
    },
    summary: "Engineer with 3 years of Node.js experience.",
    experience: [
      {
        company: "Acme",
        role: "Engineer",
        location: "Pune",
        dateRange: "2021-Present",
        bullets: [
          "Built REST APIs serving 2M requests/day",
          "Migrated services to Docker",
        ],
      },
    ],
    projects: [
      {
        title: "Tracker",
        githubLink: "",
        liveLink: "",
        techStack: "React",
        bullets: ["Made a habit tracker used by 40 friends"],
      },
    ],
  };
}

describe("optimize prompts stay truthful", () => {
  const post = "Needs Kubernetes and Kafka.";
  const prompts = [
    buildOptimizePrompt(resume(), post, scoreResume(resume(), post), 1),
    buildSelfOptimizePrompt(resume(), scoreResume(resume(), ""), 1),
  ];

  it("no longer orders every missing keyword into the resume", () => {
    for (const prompt of prompts) {
      expect(prompt).not.toMatch(/MUST appear/i);
      expect(prompt).not.toMatch(/#1 priority/i);
      expect(prompt).not.toMatch(/MUST ADD THESE/);
    }
  });

  it("never lets one entry borrow a skill from elsewhere in the resume", () => {
    for (const prompt of prompts) {
      expect(prompt).toMatch(/never add a tool, platform or skill\*\* the same entry doesn't mention/i);
      expect(prompt).toMatch(/NEVER ADD THESE, THE CANDIDATE DECIDES/);
    }
  });

  it("forbids numbers that are not already in the resume", () => {
    for (const prompt of prompts) {
      expect(prompt).toMatch(/never introduce a number/i);
    }
  });
});

describe("finalizeOptimizedResume guards against invented metrics", () => {
  it("reverts a bullet that gains a metric the resume never stated", () => {
    const rewritten = resume();
    rewritten.experience[0].bullets[1] =
      "Migrated services to Docker, reducing infrastructure costs by 20%";

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.experience[0].bullets[1]).toBe("Migrated services to Docker");
  });

  it("keeps a rewording whose numbers all come from the original", () => {
    const rewritten = resume();
    rewritten.experience[0].bullets[0] =
      "Engineered REST APIs handling 2M requests/day";

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.experience[0].bullets[0]).toBe(
      "Engineered REST APIs handling 2M requests/day",
    );
  });

  it("doesn't tie a skill from the summary to a job that never mentions it", () => {
    const rewritten = resume();
    rewritten.experience[0].bullets[0] =
      "Engineered Node.js REST APIs handling 2M requests/day";

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.experience[0].bullets[0]).toBe(
      "Built REST APIs serving 2M requests/day",
    );
  });

  it("drops an extra bullet built on an invented metric", () => {
    const rewritten = resume();
    rewritten.projects[0].bullets.push("Cut page load time by 65% with caching");

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.projects[0].bullets).toEqual([
      "Made a habit tracker used by 40 friends",
    ]);
  });

  it("restores the summary when it inflates years of experience", () => {
    const rewritten = resume();
    rewritten.summary = "Senior engineer with 6+ years of Node.js experience.";

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.summary).toBe("Engineer with 3 years of Node.js experience.");
  });

  it("drops an extra bullet describing work the resume never mentions", () => {
    const rewritten = resume();
    rewritten.experience[0].bullets.push("Documented the deployment runbook");

    const result = finalizeOptimizedResume(rewritten, resume());

    expect(result.experience[0].bullets).not.toContain(
      "Documented the deployment runbook",
    );
    expect(result.experience[0].bullets).toHaveLength(2);
  });
});

describe("redactContactForAI", () => {
  it("blanks every contact field without touching the original", () => {
    const original = resume();
    const redacted = redactContactForAI(original);

    expect(Object.values(redacted.contact).every((v) => v === "")).toBe(true);
    expect(original.contact.email).toBe("asha@example.com");
    expect(redacted.experience).toEqual(original.experience);
  });

  it("gets the real contact details back after a rewrite", () => {
    const original = resume();
    const fromAI = redactContactForAI(original);

    const result = finalizeOptimizedResume(fromAI, original);

    expect(result.contact).toEqual(original.contact);
  });
});
