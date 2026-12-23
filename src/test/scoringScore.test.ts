import { describe, expect, it } from "vitest";
import { createEmptyResume, type ResumeData } from "../types/resume";
import { CAPPED_TOTAL, type MatchScore } from "../scoring/score";
import { scoreResume } from "../scoring/scoreResume";
import { extractRequirements } from "../scoring/extractRequirements";
import { SCORING_PAIRS } from "../scoring/fixtures/pairs";
import { tokenize } from "../scoring/text";

const JD = `Frontend Developer

Requirements:
- React
- TypeScript
- Jest
- MySQL or PostgreSQL

Nice to have: Docker`;

function resumeWith(parts: { skills?: string; bullets?: string[]; summary?: string }): ResumeData {
  const base = createEmptyResume();
  return {
    ...base,
    contact: { ...base.contact, name: "Test Person", email: "t@example.com", phone: "+91 90000 00000" },
    summary: parts.summary ?? "",
    skills: [{ label: "Skills", skills: parts.skills ?? "" }],
    experience: [],
    projects: [
      {
        title: "Shop app",
        githubLink: "",
        liveLink: "",
        techStack: "",
        bullets: parts.bullets ?? [],
      },
    ],
  };
}

const req = (score: MatchScore, name: string) =>
  score.requirements.find((r) => r.name === name)!;

describe("scoreResume", () => {
  it("gives the same result every time", () => {
    const pair = SCORING_PAIRS[0];
    const first = scoreResume(pair.resume, pair.jobDescription);
    for (let i = 0; i < 5; i++) {
      expect(scoreResume(pair.resume, pair.jobDescription)).toEqual(first);
    }
  });

  it("credits a skill used in a bullet more than one only listed", () => {
    const listed = scoreResume(resumeWith({ skills: "React" }), JD);
    const used = scoreResume(
      resumeWith({ bullets: ["Built the storefront in React for 3 clubs"] }),
      JD,
    );
    expect(req(listed, "React").where).toBe("skills");
    expect(req(used, "React").where).toBe("bullet");
    expect(req(used, "React").credit).toBeGreaterThan(req(listed, "React").credit);
  });

  it("does not read ordinary words as skills", () => {
    const jd = "Analyst\n\nRequirements:\n- Excel\n- SQL";
    const prose = scoreResume(
      resumeWith({ bullets: ["Helped the team excel at reporting every week"] }),
      jd,
    );
    expect(req(prose, "Excel").status).toBe("missing");

    const list = scoreResume(resumeWith({ skills: "sql, excel" }), jd);
    expect(req(list, "Excel").status).toBe("matched");
  });

  it("flags a misspelt skill instead of counting or dropping it", () => {
    const score = scoreResume(resumeWith({ skills: "Reactt, Typescirpt" }), JD);
    const ts = req(score, "TypeScript");
    expect(ts.status).toBe("typo");
    expect(ts.typo).toBe("Typescirpt");
    expect(ts.credit).toBeGreaterThan(0);
    expect(ts.credit).toBeLessThan(0.7);
  });

  it("accepts either side of an 'A or B' requirement", () => {
    const mysql = scoreResume(resumeWith({ skills: "MySQL" }), JD);
    const postgres = scoreResume(resumeWith({ skills: "Postgres" }), JD);
    expect(req(mysql, "MySQL or PostgreSQL").via).toBe("MySQL");
    expect(req(postgres, "MySQL or PostgreSQL").via).toBe("PostgreSQL");
    expect(req(mysql, "MySQL or PostgreSQL").credit).toBe(
      req(postgres, "MySQL or PostgreSQL").credit,
    );
  });

  it("never drops when a required skill is added, or rises when one is removed", () => {
    const without = scoreResume(
      resumeWith({ skills: "React", bullets: ["Built the storefront in React for 3 clubs"] }),
      JD,
    );
    const withJest = scoreResume(
      resumeWith({ skills: "React, Jest", bullets: ["Built the storefront in React for 3 clubs"] }),
      JD,
    );
    expect(withJest.total).toBeGreaterThanOrEqual(without.total);
    expect(req(withJest, "Jest").credit).toBeGreaterThan(req(without, "Jest").credit);
  });

  it("rewards showing skills over stuffing them into the skills list", () => {
    const bullets = [
      "Built the storefront in React and TypeScript for 3 college clubs",
      "Wrote Jest tests covering 40 components and the MySQL data layer",
    ];
    const plainBullets = [
      "Built the storefront for 3 college clubs",
      "Wrote tests covering 40 components and the data layer",
    ];
    const shown = scoreResume(resumeWith({ bullets }), JD);
    const stuffed = scoreResume(
      resumeWith({ skills: "React, TypeScript, Jest, MySQL", bullets: plainBullets }),
      JD,
    );
    expect(shown.total).toBeGreaterThan(stuffed.total);
  });

  it("caps the total when most must-haves are missing", () => {
    const polished = resumeWith({
      summary:
        "Backend developer with two internships building Java services for payments teams in Chennai and Pune.",
      skills: "Java, Spring Boot",
      bullets: [
        "Built 12 REST APIs in Java and Spring Boot for the invoicing service",
        "Reduced response time by 30% by adding indexes to 8 tables",
        "Led a team of 4 to ship the refunds flow in 6 weeks",
      ],
    });
    const score = scoreResume(polished, JD);
    expect(score.mustCoverage).toBeLessThan(0.5);
    expect(score.total).toBeLessThanOrEqual(CAPPED_TOTAL);
  });

  it("reports a total that is the weighted average of its parts", () => {
    for (const pair of SCORING_PAIRS) {
      const score = scoreResume(pair.resume, pair.jobDescription);
      const weight = score.parts.reduce((sum, p) => sum + p.weight, 0);
      const average = score.parts.reduce((sum, p) => sum + p.weight * p.score, 0) / weight;
      if (!score.capped) expect(Math.abs(score.total - average)).toBeLessThanOrEqual(1);
      expect(score.total).toBeGreaterThanOrEqual(0);
      expect(score.total).toBeLessThanOrEqual(100);
    }
  });

  it("scores without a keyword part when the job names no skills", () => {
    const score = scoreResume(SCORING_PAIRS[0].resume, "We are hiring. Apply now.");
    expect(score.parts.map((p) => p.id)).toEqual(["bullets", "completeness"]);
    expect(score.mustCoverage).toBeNull();
  });
});

describe("scoring golden set", () => {
  const keyOf = (term: string) => tokenize(term).join(" ");

  for (const pair of SCORING_PAIRS) {
    describe(pair.id, () => {
      const labelled = [...pair.labels.mustHave, ...pair.labels.niceToHave].map(keyOf);
      // An "A or B" requirement counts as each of its options. A label matches
      // an option under any of its spellings ("REST APIs" or "RESTful").
      const extracted = extractRequirements(pair.jobDescription).flatMap((r) =>
        r.options.map((option) => ({ ...option, priority: r.priority })),
      );

      it("finds at least 85% of the hand-labelled terms", () => {
        const found = labelled.filter((key) => extracted.some((o) => o.keys.includes(key)));
        expect(found.length / labelled.length).toBeGreaterThanOrEqual(0.85);
      });

      it("returns at most 10% terms a human would not have listed", () => {
        const extra = extracted.filter((o) => !o.keys.some((key) => labelled.includes(key)));
        expect(extra.map((o) => o.name)).toHaveLength(
          Math.min(extra.length, Math.floor(extracted.length * 0.1)),
        );
      });

      it("marks every labelled must-have as must-have", () => {
        const must = extracted.filter((o) => o.priority === "must").flatMap((o) => o.keys);
        for (const term of pair.labels.mustHave) expect(must).toContain(keyOf(term));
      });
    });
  }

  it("ranks the strong match above the partial one", () => {
    const total = (id: string) => {
      const pair = SCORING_PAIRS.find((p) => p.id === id)!;
      return scoreResume(pair.resume, pair.jobDescription).total;
    };
    expect(total("backend-java-strong")).toBeGreaterThan(total("frontend-intern-partial"));
    expect(total("backend-java-strong")).toBeGreaterThan(total("data-analyst-gap"));
  });
});
