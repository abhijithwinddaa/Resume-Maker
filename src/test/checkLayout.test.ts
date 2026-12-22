import { describe, expect, it } from "vitest";
import { layoutText, type TextPiece } from "../check/layout";

const PAGE = 600;
/** One piece of 10-point text; letters are about 5 points wide. */
const at = (x: number, y: number, text: string, size = 10): TextPiece => ({
  text,
  x,
  y,
  size,
  width: text.length * size * 0.5,
});

describe("layoutText", () => {
  it("puts lines in reading order, whatever order they are stored in", () => {
    const pieces = [at(40, 700, "Second"), at(40, 720, "First"), at(40, 680, "Third")];
    expect(layoutText(pieces, PAGE)).toBe("First\nSecond\nThird");
  });

  it("joins pieces of a word, and adds spaces where there is a gap", () => {
    const pieces = [at(40, 700, "Jav"), at(55, 700, "a"), at(64, 700, "and"), at(83, 700, "SQL")];
    expect(layoutText(pieces, PAGE)).toBe("Java and SQL");
  });

  it("keeps a date on the right with its line", () => {
    const pieces = [at(40, 700, "Campus Labs"), at(480, 701, "May 2024"), at(40, 685, "Built the sign-up page")];
    expect(layoutText(pieces, PAGE)).toBe("Campus Labs May 2024\nBuilt the sign-up page");
  });

  it("doesn't mistake a column of dates for a second column", () => {
    const pieces = Array.from({ length: 6 }, (_, i) => [
      at(40, 700 - i * 30, `Job ${i}`),
      at(500, 700 - i * 30, `202${i}`),
      at(40, 685 - i * 30, "Built a page that students use every day to check their bus and mess timings"),
    ]).flat();
    expect(layoutText(pieces, PAGE).split("\n")[0]).toBe("Job 0 2020");
  });

  it("reads a two-column page one column at a time, with the name first", () => {
    const left = ["SKILLS", "Java", "SQL", "Git", "LANGUAGES", "Hindi"];
    const right = ["PROJECTS", "Bus App", "Built the bus app in Java", "Mess Menu", "Wrote the menu page", "EDUCATION"];
    const pieces = [
      at(150, 760, "ASHA RAO, SOFTWARE ENGINEER", 24),
      ...left.map((text, i) => at(40, 700 - i * 20, text)),
      ...right.map((text, i) => at(260, 700 - i * 20, text)),
    ];
    expect(layoutText(pieces, PAGE).split("\n")).toEqual(["ASHA RAO, SOFTWARE ENGINEER", ...left, ...right]);
  });

  it("keeps dates and places on the right with their lines", () => {
    const right = ["May 2024 - Jul 2024", "Kochi, Kerala", "Jan 2023 - Mar 2023", "Remote", "2021 - 2025", "Pune, India"];
    const pieces = right.flatMap((text, i) => [
      at(40, 700 - i * 15, `Line ${i}`),
      at(560 - text.length * 5, 700 - i * 15, text),
    ]);
    expect(layoutText(pieces, PAGE).split("\n")).toEqual(right.map((text, i) => `Line ${i} ${text}`));
  });

  it("handles an empty page", () => {
    expect(layoutText([], PAGE)).toBe("");
    expect(layoutText([at(40, 700, "  ")], PAGE)).toBe("");
  });
});
