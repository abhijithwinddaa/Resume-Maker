import { describe, expect, it } from "vitest";
import { extractRequirements } from "../scoring/extractRequirements";
import { isOneEditApart, stemToken, tokenize } from "../scoring/text";

const names = (jd: string, candidates?: string[]) =>
  extractRequirements(jd, { candidates }).map((r) => r.name);
const find = (jd: string, name: string) =>
  extractRequirements(jd).find((r) => r.name === name);

describe("scoring text helpers", () => {
  it("folds plurals and -ing/-ed but leaves product names alone", () => {
    expect(stemToken("tests")).toBe("test");
    expect(stemToken("testing")).toBe("test");
    expect(stemToken("tested")).toBe("test");
    expect(stemToken("spring")).toBe("spring");
    expect(stemToken("redis")).toBe("redis");
    expect(stemToken("css")).toBe("css");
    expect(stemToken("c++")).toBe("c++");
  });

  it("gives the same tokens for spelling variants", () => {
    expect(tokenize("REST APIs")).toEqual(tokenize("rest api"));
    expect(tokenize("Node.js")).toEqual(tokenize("NodeJS"));
    expect(tokenize("A/B tests")).toEqual(tokenize("a/b testing"));
  });

  it("detects exactly one typing slip", () => {
    expect(isOneEditApart("javascript", "javascirpt")).toBe(true); // swap
    expect(isOneEditApart("python", "pyhton")).toBe(true);
    expect(isOneEditApart("docker", "doker")).toBe(true); // missing letter
    expect(isOneEditApart("docker", "dockerr")).toBe(true); // extra letter
    expect(isOneEditApart("docker", "docker")).toBe(false);
    expect(isOneEditApart("docker", "rocket")).toBe(false);
  });
});

describe("extractRequirements", () => {
  it("finds named skills and skips ordinary words that look like them", () => {
    const prose =
      "We want someone who will go the extra mile, excel in a team and handle the rest.";
    expect(names(prose)).toEqual([]);
    expect(names("Experience with Go, Excel and REST services")).toEqual([
      "Go",
      "Excel",
      "REST APIs",
    ]);
  });

  it("prefers the longest name", () => {
    expect(names("Build services in Spring Boot")).toEqual(["Spring Boot"]);
    expect(names("Tests with React Testing Library")).toEqual([
      "React Testing Library",
    ]);
    expect(names("Pipelines on GitHub Actions")).toEqual(["GitHub Actions"]);
  });

  it("never returns generic verbs as requirements", () => {
    const jd = "Design, implement and deploy features. Mentor juniors. 3+ years.";
    expect(names(jd)).toEqual([]);
  });

  it("reads priority from the section a skill appears in", () => {
    const jd = `Backend Developer

Responsibilities:
- Deploy with Docker

Requirements:
- Python

Nice to have: Kafka`;
    expect(find(jd, "Docker")?.priority).toBe("normal");
    expect(find(jd, "Python")?.priority).toBe("must");
    expect(find(jd, "Kafka")?.priority).toBe("nice");
  });

  it("treats the job title and 'must' wording as must-have", () => {
    const jd = `React Developer
We use Redis. Kubernetes is mandatory.`;
    expect(find(jd, "React")?.priority).toBe("must");
    expect(find(jd, "Kubernetes")?.priority).toBe("must");
  });

  it("keeps the strongest priority when a skill appears twice", () => {
    const jd = `Role

Preferred:
- Docker

Requirements:
- Docker`;
    expect(find(jd, "Docker")?.priority).toBe("must");
    expect(find(jd, "Docker")?.mentions).toBe(2);
  });

  it("turns 'A or B' into one requirement either can satisfy", () => {
    const jd = `Role

Requirements:
- MySQL or PostgreSQL
- Git`;
    const requirements = extractRequirements(jd);
    expect(requirements.map((r) => r.name)).toEqual(["MySQL or PostgreSQL", "Git"]);
    expect(requirements[0].options.map((o) => o.name)).toEqual([
      "MySQL",
      "PostgreSQL",
    ]);
  });

  it("orders must-haves first", () => {
    const jd = `Role

Nice to have: Kafka

Requirements:
- Java`;
    expect(names(jd)).toEqual(["Java", "Kafka"]);
  });

  describe("AI-proposed candidates", () => {
    const jd = `Payments Engineer

Requirements:
- Java
- Experience with payment gateways and UPI integrations`;

    it("keeps a candidate that is literally in the job description", () => {
      const result = extractRequirements(jd, { candidates: ["payment gateways"] });
      const added = result.find((r) => r.name === "payment gateways");
      expect(added?.type).toBe("phrase");
      expect(added?.priority).toBe("must");
    });

    it("rejects a candidate the job description never mentions", () => {
      expect(names(jd, ["Kubernetes", "blockchain"])).toEqual(["Java"]);
    });

    it("rejects generic filler and does not duplicate known skills", () => {
      expect(names(jd, ["experience", "Java", "java"])).toEqual(["Java"]);
    });
  });

  it("is deterministic", () => {
    const jd = "Requirements:\n- React, TypeScript, Jest\nNice to have: Docker";
    expect(extractRequirements(jd)).toEqual(extractRequirements(jd));
  });
});
