/* The instant check page, using its real markup. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AVERAGE, STRONG } from "../scoring/fixtures/plainResumes";
import { ROLES } from "../scoring/roles";
import { toShares } from "../scoring/wording";
import { readCheckedResume } from "../utils/checkedResume";

const readPdf = vi.hoisted(() => vi.fn());
const trackEvent = vi.hoisted(() => vi.fn());
vi.mock("../check/readPdf", () => ({ readPdf }));
vi.mock("../utils/analytics", () => ({ initAnalytics: vi.fn(), trackPageView: vi.fn(), trackEvent }));

import { continueUrl, startCheck } from "../check/main";

const markup = new DOMParser().parseFromString(readFileSync("check/index.html", "utf8"), "text/html").body.innerHTML;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const role = (id: string) => $<HTMLInputElement>(`[data-roles] input[value="${id}"]`);
const total = () => Number($("[data-total]").textContent);
const status = () => $("[data-status]").textContent;

function open(search = "") {
  window.history.replaceState(null, "", `/check/${search}`);
  document.body.innerHTML = markup;
  startCheck(document);
}
function paste(text: string) {
  $<HTMLTextAreaElement>("[data-paste]").value = text;
  $("[data-paste-check]").click();
}
function choosePdf(file = new File(["%PDF"], "Asha_Rao_Resume.pdf", { type: "application/pdf" })) {
  const input = $<HTMLInputElement>("[data-file]");
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change"));
}

beforeEach(() => {
  sessionStorage.clear();
  readPdf.mockReset().mockResolvedValue({ text: AVERAGE, links: ["https://github.com/priya"] });
  trackEvent.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("the instant check", () => {
  it("scores a PDF for the chosen job, with the first fixes", async () => {
    open();
    role("data-analyst").click();
    choosePdf();
    await vi.waitFor(() => expect($("[data-result]").hidden).toBe(false));
    expect(total()).toBeGreaterThan(0);
    expect(document.querySelectorAll("[data-fix]").length).toBeGreaterThan(0);
    expect(document.activeElement?.id).toBe("ck-result-title");
  });

  it("works in either order: resume first, job second", () => {
    open();
    paste(STRONG);
    expect($("[data-result]").hidden).toBe(true);
    expect(status()).toContain("pick a job");
    role("web-developer").click();
    expect($("[data-result]").hidden).toBe(false);
  });

  it("starts with the job named in the link", () => {
    open("?role=web-developer&utm_source=instagram");
    expect(role("web-developer").checked).toBe(true);
    paste(STRONG);
    expect($("[data-result]").hidden).toBe(false);
  });

  it("scores again for another job without adding the resume again", () => {
    open("?role=web-developer");
    paste(STRONG);
    const before = total();
    const picker = $<HTMLSelectElement>("[data-result] select");
    picker.value = "data-science";
    picker.dispatchEvent(new Event("change"));
    expect(total()).toBeLessThan(before);
    expect(role("data-science").checked).toBe(true);
    expect(document.activeElement?.tagName).toBe("SELECT");
  });

  it("scores against a pasted job post", () => {
    open();
    role("job-post").click();
    expect($("[data-job-box]").hidden).toBe(false);
    paste(STRONG);
    expect($("[data-result]").hidden).toBe(true);
    $<HTMLTextAreaElement>("[data-job]").value = ROLES.find((r) => r.id === "web-developer")!.post;
    $("[data-job-check]").click();
    expect($("[data-result]").hidden).toBe(false);
    expect($("[data-result]").textContent).toContain("the job post you pasted");
  });

  it("shows shares that add up to 100", () => {
    expect(toShares([50, 20, 10])).toEqual([63, 25, 12]);
    expect(toShares([20, 10])).toEqual([67, 33]);
  });

  it("carries the resume into the editor", async () => {
    open("?role=data-analyst&utm_source=instagram&utm_campaign=reel5");
    choosePdf();
    await vi.waitFor(() => expect($("[data-result]").hidden).toBe(false));
    const link = $<HTMLAnchorElement>("[data-continue]");
    expect(link.getAttribute("href")).toBe("/app/?utm_source=instagram&utm_campaign=reel5&mode=edit&from=check");
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(readCheckedResume(Date.now())).toEqual({
      text: AVERAGE,
      links: ["https://github.com/priya"],
      fileName: "Asha_Rao_Resume.pdf",
      role: "data-analyst",
      jobPost: "",
    });

    // Back on this page with another file: the first one must not be opened instead.
    readPdf.mockResolvedValue({ text: "", links: [] });
    choosePdf();
    await vi.waitFor(() => expect(status()).toContain("scan or a picture"));
    expect(readCheckedResume(Date.now())).toBeNull();
  });

  it("carries a pasted job post too, so the score stays the same", () => {
    open();
    role("job-post").click();
    $<HTMLTextAreaElement>("[data-job]").value = "  Data analyst intern. Must have: Python, SQL, Excel.  ";
    paste(STRONG);
    const link = $<HTMLAnchorElement>("[data-continue]");
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(readCheckedResume(Date.now())).toMatchObject({
      role: null,
      jobPost: "Data analyst intern. Must have: Python, SQL, Excel.",
    });
  });

  it("explains a scan, and offers both ways on", async () => {
    readPdf.mockResolvedValue({ text: "", links: [] });
    open("?role=data-analyst");
    choosePdf();
    await vi.waitFor(() => expect(status()).toContain("scan or a picture"));
    expect($<HTMLDetailsElement>("[data-paste-box]").open).toBe(true);
    expect($("[data-status] a").getAttribute("href")).toBe(continueUrl("?role=data-analyst"));
  });

  it("explains a locked file, a wrong file and one that is too big", async () => {
    open("?role=data-analyst");
    readPdf.mockRejectedValue(Object.assign(new Error("x"), { name: "PasswordException" }));
    choosePdf();
    await vi.waitFor(() => expect(status()).toContain("password"));
    choosePdf(new File(["x"], "resume.docx"));
    expect(status()).toContain("isn't a PDF");
    const big = new File(["x"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    choosePdf(big);
    expect(status()).toContain("over 5 MB");
  });

  it("uses the text when it is pasted while a PDF is still being read", async () => {
    let finish = (_: unknown) => {};
    readPdf.mockReturnValue(new Promise((done) => (finish = done)));
    open("?role=web-developer");
    choosePdf();
    paste(STRONG);
    const score = total();
    finish({ text: AVERAGE, links: [] });
    await new Promise((done) => setTimeout(done, 20));
    expect(total()).toBe(score);
    expect($("[data-file-label]").textContent).not.toBe("Reading…");
  });

  it("shows resume text as text, never as part of the page", () => {
    open("?role=web-developer");
    paste(`Asha Rao asha@example.com\nProjects\n- Helped with <img src=x onerror=alert(1)> stuff\n${"word ".repeat(50)}`);
    expect($("[data-result]").hidden).toBe(false);
    expect($("[data-result]").querySelector("img")).toBeNull();
  });

  it("never puts resume text or file names in analytics", async () => {
    open("?role=data-analyst");
    choosePdf();
    await vi.waitFor(() => expect($("[data-result]").hidden).toBe(false));
    paste(STRONG);
    paste("too short");
    const sent = JSON.stringify(trackEvent.mock.calls);
    expect(trackEvent.mock.calls.length).toBeGreaterThan(3);
    const values = trackEvent.mock.calls.flatMap(([, props]) => Object.values(props ?? {}));
    expect(values.every((v) => typeof v === "string" && /^[a-z_-]+$/.test(v))).toBe(true);
    expect(sent).not.toMatch(/Priya|Arjun|Asha|\.pdf/i);
  });
});
