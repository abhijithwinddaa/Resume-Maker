import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = new DOMParser().parseFromString(readFileSync("index.html", "utf8"), "text/html");
const buttons = Array.from(page.querySelectorAll<HTMLElement>("a[data-cta]"));

/** Page text with line breaks and spacing evened out. */
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

it("gives search engines the same answers as the page", () => {
  const visible = Object.fromEntries(
    Array.from(page.querySelectorAll("#faq details")).map((d) => [
      plain(d.querySelector("summary")?.textContent),
      plain(d.querySelector("p")?.textContent),
    ]),
  );
  const data = Array.from(page.querySelectorAll('script[type="application/ld+json"]'))
    .map((script) => JSON.parse(script.textContent ?? "{}"))
    .find((block) => block["@type"] === "FAQPage");
  const answers = data.mainEntity.map((q: { name: string; acceptedAnswer: { text: string } }) => [
    plain(q.name),
    plain(q.acceptedAnswer.text),
  ]);
  expect(Object.fromEntries(answers)).toEqual(visible);
});

describe("landing page buttons", () => {
  it("each open the tool their label names", () => {
    const opens = Object.fromEntries(buttons.map((b) => [b.dataset.cta, [b.textContent?.trim(), b.dataset.mode]]));
    expect(opens).toEqual({
      nav: ["Check my resume free", "check"],
      "nav-menu": ["Check my resume free", "check"],
      hero: ["Check my resume free", "check"],
      how: ["Start with my resume", "edit"],
      control: ["Try it on my resume", "ats"],
      final: ["Check my resume free", "check"],
      "final-create": ["Build one from scratch", "create"],
    });
  });
});
