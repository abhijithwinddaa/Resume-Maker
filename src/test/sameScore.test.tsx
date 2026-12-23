/* One score everywhere: the badge in the editor and the score screen both show
   what scoreResume says, for the job that is picked. */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AVERAGE_IN_EDITOR } from "../scoring/fixtures/editorResumes";
import { findRole } from "../scoring/roles";
import { scoreResume } from "../scoring/scoreResume";
import { useAppStore } from "../store/appStore";
import { createEmptyResume } from "../types/resume";

const placements = vi.hoisted(() => vi.fn());
vi.mock("../utils/aiService", async (original) => ({
  ...(await original<typeof import("../utils/aiService")>()),
  getKeywordPlacements: placements,
}));

import { LiveScoreBadge } from "../components/LiveScoreBadge";
import { ScoreScreen } from "../components/ScoreScreen";

const resume = AVERAGE_IN_EDITOR;
const totalFor = (roleId: string) => scoreResume(resume, findRole(roleId)!.post).total;
const noop = () => {};
const pasteJobPost = vi.fn();

function openScoreScreen(props: Partial<React.ComponentProps<typeof ScoreScreen>> = {}) {
  useAppStore.setState({ step: "score" });
  return render(
    <ScoreScreen
      handleOptimize={noop}
      handleStopOptimize={noop}
      handleEdit={noop}
      handleExportDocx={noop}
      handleExportPDF={noop}
      isCompactScreen
      useStickyMobileActions={false}
      isOptimizeCoolingDown={false}
      optimizeCooldownRemaining={0}
      showMobileResumePreview={false}
      setShowMobileResumePreview={noop}
      isExporting={false}
      onPasteJobPost={pasteJobPost}
      {...props}
    />,
  );
}
const bigNumber = () => Number(document.querySelector(".score-number")!.textContent);
const picker = () => screen.getByRole<HTMLSelectElement>("combobox", { name: /checked for/i });
const pick = (value: string) => fireEvent.change(picker(), { target: { value } });

beforeEach(() => {
  // jsdom fails on some of the app's rules, and nothing here depends on them.
  document.querySelectorAll("style").forEach((style) => style.remove());
  localStorage.clear();
  pasteJobPost.mockReset();
  placements.mockReset();
  useAppStore.setState({
    resumeData: resume,
    jdText: "",
    targetRole: null,
    previousScore: null,
    optimizeDone: false,
    isOptimizing: false,
    keywordSuggestions: null,
    activeKeyword: null,
    error: null,
  });
});
afterEach(cleanup);

describe("the score screen", () => {
  it("shows the score for the picked job, and changes with it", () => {
    openScoreScreen();
    for (const role of ["data-analyst", "web-developer"]) {
      pick(role);
      expect(bigNumber()).toBe(totalFor(role));
    }
    expect(totalFor("data-analyst")).not.toBe(totalFor("web-developer"));
  });

  it("asks for a job, and says the score only covers the writing until then", () => {
    openScoreScreen();
    expect(bigNumber()).toBe(scoreResume(resume, "").total);
    expect(picker().value).toBe("");
    expect(screen.getByText(/Pick a job to check your skills too/)).toBeInTheDocument();
    expect(screen.queryByText("Skills for this job")).not.toBeInTheDocument();
  });

  it("uses a pasted job post, and can switch between it and a role", () => {
    useAppStore.setState({ jdText: findRole("data-analyst")!.post });
    openScoreScreen();
    expect(picker().value).toBe("pasted");
    expect(bigNumber()).toBe(totalFor("data-analyst"));
    pick("web-developer");
    expect(bigNumber()).toBe(totalFor("web-developer"));
    pick("pasted");
    expect(bigNumber()).toBe(totalFor("data-analyst"));
    pick("paste-one");
    expect(pasteJobPost).toHaveBeenCalledTimes(1);
  });

  it("follows the resume at once, so it can't be out of date", () => {
    useAppStore.setState({ targetRole: "data-analyst" });
    openScoreScreen();
    const before = bigNumber();
    const next = { ...resume, projects: [] };
    act(() => useAppStore.setState({ resumeData: next }));
    expect(bigNumber()).toBe(scoreResume(next, findRole("data-analyst")!.post).total);
    expect(bigNumber()).toBeLessThan(before);
  });

  it("only claims an improvement when the score really went up", () => {
    useAppStore.setState({ targetRole: "data-analyst", optimizeDone: true, previousScore: totalFor("data-analyst") });
    openScoreScreen();
    expect(screen.queryByText(/Improved:/)).not.toBeInTheDocument();
    cleanup();
    useAppStore.setState({ previousScore: totalFor("data-analyst") - 5 });
    openScoreScreen();
    expect(screen.getByText(/Improved:/)).toBeInTheDocument();
  });

  it("offers a place only for skills the AI found a line for", async () => {
    placements.mockImplementation(async (_resume: unknown, names: string[]) => ({
      [names[0]]: [
        { section: "summary", originalText: "", suggestedText: `Uses ${names[0]}`, explanation: "It fits here." },
      ],
    }));
    useAppStore.setState({ targetRole: "data-analyst" });
    openScoreScreen();
    fireEvent.click(screen.getByRole("button", { name: /Find where they fit/ }));
    expect(await screen.findByText(/Tap a skill with an arrow/)).toBeInTheDocument();
    const { missing } = scoreResume(resume, findRole("data-analyst")!.post).skills;
    const withArrow = document.querySelectorAll(".tag-missing-interactive");
    expect(withArrow.length).toBe(1);
    expect(screen.getByRole("button", { name: /Look again/ })).toBeEnabled();
    expect(missing.length).toBeGreaterThan(1);
    // Which project a listed skill was used in is not something to guess.
    expect(placements.mock.lastCall![1]).not.toContain("Python");
  });

  it("says so when finding places fails", async () => {
    placements.mockRejectedValue(new Error("busy"));
    useAppStore.setState({ targetRole: "data-analyst" });
    openScoreScreen();
    fireEvent.click(screen.getByRole("button", { name: /Find where they fit/ }));
    expect(await screen.findByText(/That didn't work/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Find where they fit/ })).toBeEnabled();
  });
});

describe("the live badge", () => {
  const badge = () => screen.getByRole("button", { name: /^Live check: / });

  it("shows the same number as the score screen", () => {
    useAppStore.setState({ targetRole: "data-analyst" });
    render(<LiveScoreBadge resume={resume} onOpenScore={noop} onPasteJobPost={noop} />);
    expect(badge()).toHaveAccessibleName(`Live check: ${totalFor("data-analyst")} out of 100. Show what to improve.`);
    cleanup();
    openScoreScreen();
    expect(bigNumber()).toBe(totalFor("data-analyst"));
  });

  it("lets you pick the job there, and lists what to fix with its points", () => {
    const onOpenScore = vi.fn();
    render(<LiveScoreBadge resume={resume} onOpenScore={onOpenScore} onPasteJobPost={noop} />);
    fireEvent.click(badge());
    pick("data-analyst");
    const dialog = screen.getByRole("dialog", { name: "Live check details" });
    const check = scoreResume(resume, findRole("data-analyst")!.post);
    expect(dialog).toHaveTextContent(`Live check · ${check.total}/100`);
    for (const fix of check.fixes) expect(dialog).toHaveTextContent(fix.title);
    fireEvent.click(within(dialog).getByRole("button", { name: "See the full check" }));
    expect(onOpenScore).toHaveBeenCalledTimes(1);
  });

  it("copes with an empty resume", () => {
    render(<LiveScoreBadge resume={createEmptyResume()} onOpenScore={noop} onPasteJobPost={noop} />);
    expect(badge()).toHaveAccessibleName(/Live check: \d+ out of 100/);
  });
});
