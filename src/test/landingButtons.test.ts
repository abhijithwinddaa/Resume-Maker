import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = new DOMParser().parseFromString(readFileSync("index.html", "utf8"), "text/html");
const buttons = Array.from(page.querySelectorAll<HTMLElement>("a[data-cta]"));

describe("landing page buttons", () => {
  it("each open the tool their label names", () => {
    const opens = Object.fromEntries(buttons.map((b) => [b.dataset.cta, [b.textContent?.trim(), b.dataset.mode]]));
    expect(opens).toEqual({
      nav: ["Check my resume free", "ats"],
      "nav-menu": ["Check my resume free", "ats"],
      hero: ["Check my resume free", "ats"],
      how: ["Start with my resume", "edit"],
      control: ["Try it on my resume", "ats"],
      final: ["Check my resume free", "ats"],
      "final-create": ["Build one from scratch", "create"],
    });
  });
});
