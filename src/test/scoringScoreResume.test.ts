import { describe, expect, it } from "vitest";
import { AVERAGE_IN_EDITOR, STRONG_IN_EDITOR, WEAK_IN_EDITOR } from "../scoring/fixtures/editorResumes";
import { AVERAGE, STRONG, WEAK } from "../scoring/fixtures/plainResumes";
import { checkResume } from "../scoring/instantCheck";
import { readPlainResume } from "../scoring/plainText";
import { resumeToText } from "../scoring/resumeText";
import { ROLES, findRole } from "../scoring/roles";
import { scoreResume } from "../scoring/scoreResume";
import { createEmptyResume, type ResumeData } from "../types/resume";

const post = (role: string) => findRole(role)!.post;
const PAIRS: [string, string, ResumeData][] = [
  ["weak", WEAK, WEAK_IN_EDITOR],
  ["average", AVERAGE, AVERAGE_IN_EDITOR],
  ["strong", STRONG, STRONG_IN_EDITOR],
];

describe("the same score in the free check and in the editor", () => {
  it.each(PAIRS)("%s resume, for every role", (_name, text, resume) => {
    for (const role of ROLES) {
      const inCheck = checkResume(readPlainResume(text), role.post);
      const inEditor = scoreResume(resume, role.post);
      expect([role.id, inEditor.total]).toEqual([role.id, inCheck.total]);
      expect(inEditor.fixes.map((f) => [f.kind, f.points])).toEqual(inCheck.fixes.map((f) => [f.kind, f.points]));
    }
  });

  it.each(PAIRS)("%s resume, after it is downloaded and checked again", (_name, _text, resume) => {
    for (const role of ROLES) {
      const { linkedin, github, portfolio } = resume.contact;
      const downloaded = readPlainResume(resumeToText(resume), [linkedin, github, portfolio]);
      expect(checkResume(downloaded, role.post).total).toBe(scoreResume(resume, role.post).total);
    }
  });
});

describe("scoreResume", () => {
  it("does not change the resume it is given", () => {
    const before = structuredClone(AVERAGE_IN_EDITOR);
    scoreResume(AVERAGE_IN_EDITOR, post("data-analyst"));
    expect(AVERAGE_IN_EDITOR).toEqual(before);
  });

  it("scores an empty resume low without crashing", () => {
    const result = scoreResume(createEmptyResume(), post("java-developer"));
    expect(result.total).toBeLessThan(10);
    expect(result.fixes[0].kind).toBe("contact");
  });

  it("copes with a resume whose fields are missing", () => {
    const partial = { contact: { name: "Asha" } } as ResumeData;
    expect(scoreResume(partial, post("java-developer")).fixes[0].title).toBe("Add your email and phone number");
  });

  it("ignores bold, italic and highlight marks", () => {
    const styled: ResumeData = {
      ...STRONG_IN_EDITOR,
      projects: STRONG_IN_EDITOR.projects.map((p) => ({
        ...p,
        bullets: p.bullets.map((b) => b.replace("Built", "**Built**").replace("React", "==React==").replace("Git", "*Git*")),
      })),
    };
    expect(scoreResume(styled, post("web-developer"))).toEqual(scoreResume(STRONG_IN_EDITOR, post("web-developer")));
  });

  it("leaves out sections the person has hidden", () => {
    const hidden = scoreResume({ ...STRONG_IN_EDITOR, showExperience: false }, post("web-developer"));
    const skill = (name: string) => hidden.requirements.find((r) => r.name === name);
    expect(resumeToText({ ...STRONG_IN_EDITOR, showExperience: false })).not.toContain("Campus Labs");
    expect(skill("Express")?.where).toBe("project"); // only the tech stack still names it
  });

  it("covers only the writing when no job is picked", () => {
    const result = scoreResume(STRONG_IN_EDITOR, "");
    expect(result.parts.map((p) => p.id)).toEqual(["bullets", "completeness"]);
    expect(result.requirements).toEqual([]);
  });

  it("goes up when a listed skill is shown in a project", () => {
    const after: ResumeData = {
      ...WEAK_IN_EDITOR,
      projects: [
        { ...WEAK_IN_EDITOR.projects[0], bullets: ["Built the book search in Java with SQL, used by 40 classmates"] },
      ],
    };
    expect(scoreResume(after, post("java-developer")).total).toBeGreaterThan(
      scoreResume(WEAK_IN_EDITOR, post("java-developer")).total,
    );
  });

  it("speaks about the editor, not about a PDF, when contact details are missing", () => {
    const { fixes } = scoreResume(
      { ...WEAK_IN_EDITOR, contact: { ...WEAK_IN_EDITOR.contact, phone: "" } },
      post("java-developer"),
    );
    expect(fixes[0].kind).toBe("contact");
    expect(fixes[0].title).toBe("Add your phone number");
    expect(fixes[0].detail).not.toMatch(/icon|picture/);
  });
});

describe("a heading that software won't know", () => {
  const renamed: ResumeData = { ...STRONG_IN_EDITOR, sectionLabels: { projects: "Cool stuff" } };

  it("is the first thing to fix, with the points it really costs", () => {
    const now = scoreResume(renamed, post("web-developer"));
    const usual = scoreResume(STRONG_IN_EDITOR, post("web-developer"));
    expect(now.fixes[0]).toMatchObject({ kind: "heading", title: 'Rename "Cool stuff" to "Projects"' });
    expect(now.fixes[0].points).toBe(usual.total - now.total);
    expect(now.fixes.length).toBeLessThanOrEqual(3);
  });

  it("doesn't complain about usual names", () => {
    for (const projects of ["Academic Projects", "PERSONAL PROJECTS", "Projects & Internships"]) {
      const { fixes } = scoreResume({ ...STRONG_IN_EDITOR, sectionLabels: { projects } }, post("web-developer"));
      expect(fixes.map((f) => f.kind)).not.toContain("heading");
    }
  });

  it("says nothing about a section with nothing in it", () => {
    const { fixes } = scoreResume({ ...STRONG_IN_EDITOR, sectionLabels: { certificates: "Shiny papers" } }, post("web-developer"));
    expect(fixes.map((f) => f.kind)).not.toContain("heading");
  });
});
