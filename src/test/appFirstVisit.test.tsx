/* The first minutes of a visit, through the real <App />: arriving from the
   landing page, signing in, uploading, and when the guide may open. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../store/appStore";
import { AVERAGE_IN_EDITOR } from "../scoring/fixtures/editorResumes";
import { AVERAGE } from "../scoring/fixtures/plainResumes";
import { checkResume } from "../scoring/instantCheck";
import { readPlainResume } from "../scoring/plainText";
import { findRole } from "../scoring/roles";
import { createEmptyResume } from "../types/resume";
import { getRateLimitRemaining, recordAction, resetCooldown } from "../utils/rateLimiter";

const auth = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    primaryEmailAddressId: string;
    emailAddresses: { id: string; emailAddress: string }[];
  },
  openSignIn: vi.fn(),
}));
const parse = vi.hoisted(() => vi.fn());

vi.mock("../auth", () => ({
  LOCAL_DEV_AUTH: false,
  useAuth: () => ({ getToken: async () => "token", isLoaded: true, isSignedIn: Boolean(auth.user) }),
  useUser: () => ({ user: auth.user, isLoaded: true, isSignedIn: Boolean(auth.user) }),
  useClerk: () => ({ status: "ready", openSignIn: auth.openSignIn }),
  SignedIn: ({ children }: { children: React.ReactNode }) => (auth.user ? children : null),
  SignedOut: ({ children }: { children: React.ReactNode }) => (auth.user ? null : children),
  ClerkFailed: () => null,
  UserButton: () => null,
}));
vi.mock("../services/resumeService", () => ({
  loadLatestResume: vi.fn(async () => null),
  loadAllResumes: vi.fn(async () => []),
  saveResume: vi.fn(async () => ({ id: "row-1", name: "Untitled" })),
}));
vi.mock("../services/notificationService", () => ({ syncSignedInUser: vi.fn(async () => {}) }));
vi.mock("../services/popularityService", () => ({
  recordFeatureUsage: vi.fn(async () => {}),
  loadPopularitySnapshot: vi.fn(async () => null),
  subscribeToPopularity: vi.fn(() => () => {}),
}));
vi.mock("../hooks/useResumeAutosave", () => ({
  useResumeAutosave: () => ({ status: "idle", persist: vi.fn() }),
}));
vi.mock("../utils/pdfExtractorWorker", () => ({
  extractEmbeddedResumeData: vi.fn(async () => null),
  extractTextAndLinks: vi.fn(async () => ({ text: "Asha Rao. Python, SQL. Library App.", links: [] })),
}));
vi.mock("../utils/pdfOcr", () => ({ extractTextWithOCR: vi.fn() }));
vi.mock("../utils/templateDetector", () => ({
  detectTemplateStyle: vi.fn(async () => ({ confidence: 0 })),
}));
vi.mock("../utils/aiService", async (original) => ({
  ...(await original<typeof import("../utils/aiService")>()),
  parseResumeFromText: parse,
}));

import App from "../App";
import { loadLatestResume } from "../services/resumeService";
import { readCheckedResume, saveCheckedResume } from "../utils/checkedResume";

const USER = {
  id: "user-1",
  primaryEmailAddressId: "mail-1",
  emailAddresses: [{ id: "mail-1", emailAddress: "asha@example.com" }],
};
const INSTAGRAM =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android";

function setScreen(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const max = /max-width: (\d+)px/.exec(query);
    return {
      matches: max ? width <= Number(max[1]) : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  });
  window.matchMedia = globalThis.matchMedia;
}

const visit = (url: string) => window.history.replaceState(null, "", url);
const card = (name: RegExp) => screen.getByRole("button", { name });
const guide = () => screen.queryByRole("dialog", { name: /how it works/i });
const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));

// Loaded up front, so "the guide isn't there" can't just mean "not loaded yet".
beforeAll(() => import("../components/tour/GuidedTour"));

beforeEach(() => {
  // jsdom fails on some of the app's rules, and nothing here depends on them.
  document.querySelectorAll("style").forEach((style) => style.remove());
  localStorage.clear();
  sessionStorage.clear();
  auth.user = null;
  auth.openSignIn.mockClear();
  parse.mockReset().mockResolvedValue(createEmptyResume());
  resetCooldown("analyze");
  useAppStore.setState({ step: "landing", mode: null, resumeData: null, activeResumeId: null, error: null, jdText: "", targetRole: null });
  setScreen(1280);
  visit("/app/");
  URL.createObjectURL = vi.fn(() => "blob:resume");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("arriving from a landing page button", () => {
  it("opens sign-in for the tool the button named", () => {
    visit("/app/?mode=ats&from=landing&cta=hero");
    render(<App />);
    expect(auth.openSignIn).toHaveBeenCalledTimes(1);
    expect(card(/ATS Score and Optimize/)).toHaveAttribute("aria-pressed", "true");
  });

  it("goes straight to the tool when already signed in", async () => {
    auth.user = USER;
    visit("/app/?mode=ats&from=landing&cta=hero");
    render(<App />);
    await waitFor(() => expect(useAppStore.getState().step).toBe("input"));
    expect(useAppStore.getState().mode).toBe("ats");
  });

  it("waits inside Instagram, so sign-in doesn't cover the open-in-browser bar", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(INSTAGRAM);
    visit("/app/?mode=ats&from=landing&cta=hero");
    render(<App />);
    expect(auth.openSignIn).not.toHaveBeenCalled();
    expect(card(/ATS Score and Optimize/)).toHaveAttribute("aria-pressed", "true");
    // The bar's link must carry the choice into the real browser.
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("mode=ats")));
  });
});

describe("choosing a tool before signing in", () => {
  it("is remembered when Google sign-in reloads the page", async () => {
    const first = render(<App />);
    fireEvent.click(card(/ATS Score and Optimize/));
    expect(auth.openSignIn).toHaveBeenCalledTimes(1);
    first.unmount();

    // Back from Google: a new page load, signed in, nothing in the address.
    auth.user = USER;
    const second = render(<App />);
    await waitFor(() => expect(useAppStore.getState().step).toBe("input"));
    expect(useAppStore.getState().mode).toBe("ats");
    second.unmount();

    // Used once: a later visit starts normally.
    useAppStore.setState({ step: "landing", mode: null });
    render(<App />);
    await wait(50);
    expect(useAppStore.getState().step).toBe("landing");
  });
});

describe("coming from the instant check", () => {
  const checked = {
    text: "Asha Rao asha@example.com ".repeat(10),
    links: ["https://github.com/asha"],
    fileName: null,
    role: null,
    jobPost: "",
  };

  it("opens the checked resume in the editor after Google sign-in", async () => {
    saveCheckedResume(checked, Date.now());
    visit("/app/?mode=edit&from=check");
    const first = render(<App />);
    expect(auth.openSignIn).toHaveBeenCalledTimes(1);
    expect(parse).not.toHaveBeenCalled();
    first.unmount();

    visit("/app/"); // back from Google
    auth.user = USER;
    render(<App />);
    await waitFor(() => expect(useAppStore.getState().step).toBe("editor"));
    expect(parse).toHaveBeenCalledTimes(1);
    expect(parse.mock.calls[0].slice(1)).toEqual([checked.text.trim(), checked.links]);
    expect(readCheckedResume(Date.now())).toBeNull();
  });

  it("shows the same score in the editor as the free check did", async () => {
    parse.mockResolvedValue(AVERAGE_IN_EDITOR);
    saveCheckedResume({ ...checked, text: AVERAGE, role: "data-analyst" }, Date.now());
    auth.user = USER;
    visit("/app/?mode=edit&from=check");
    render(<App />);
    const { total } = checkResume(readPlainResume(AVERAGE, checked.links), findRole("data-analyst")!.post);
    expect(await screen.findByRole("button", { name: new RegExp(`Live check: ${total} out of 100`) })).toBeInTheDocument();
  });

  it("keeps the job post that was pasted in the free check", async () => {
    useAppStore.setState({ targetRole: "data-analyst" });
    saveCheckedResume({ ...checked, jobPost: "Must have: Python, SQL." }, Date.now());
    auth.user = USER;
    visit("/app/?mode=edit&from=check");
    render(<App />);
    await waitFor(() => expect(useAppStore.getState().step).toBe("editor"));
    expect(useAppStore.getState()).toMatchObject({ jdText: "Must have: Python, SQL.", targetRole: null });
  });

  it("opens sign-in inside Instagram too, because another browser wouldn't have the resume", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(INSTAGRAM);
    saveCheckedResume(checked, Date.now());
    visit("/app/?mode=edit&from=check");
    render(<App />);
    expect(auth.openSignIn).toHaveBeenCalledTimes(1);
  });

  it("uses the checked resume even when an older one is saved", async () => {
    const withSummary = (summary: string) => ({ ...createEmptyResume(), summary });
    vi.mocked(loadLatestResume).mockResolvedValueOnce({
      id: "old",
      user_id: USER.id,
      name: "Old",
      data: withSummary("Saved last month"),
      updated_at: "2026-11-20T00:00:00Z",
    });
    parse.mockResolvedValue(withSummary("Just checked"));
    saveCheckedResume(checked, Date.now());
    auth.user = USER;
    visit("/app/?mode=edit&from=check");
    render(<App />);
    await waitFor(() => expect(useAppStore.getState().resumeData?.summary).toBe("Just checked"));
    // A new resume, so the saved one is never overwritten.
    expect(useAppStore.getState().activeResumeId).toBeNull();
  });

  it("keeps the text ready to retry when reading it fails", async () => {
    parse.mockRejectedValue(new Error("AI is busy"));
    saveCheckedResume(checked, Date.now());
    auth.user = USER;
    visit("/app/?mode=edit&from=check");
    render(<App />);
    await waitFor(() => expect(useAppStore.getState().error).toBe("AI is busy"));
    expect(useAppStore.getState().step).toBe("input");
    expect(useAppStore.getState().resumeText).toBe(checked.text);
  });
});

describe("uploading a resume", () => {
  const upload = async () => {
    auth.user = USER;
    visit("/app/?mode=ats");
    const { container } = render(<App />);
    await waitFor(() => expect(useAppStore.getState().step).toBe("input"));
    const input = container.querySelector<HTMLInputElement>('input[type="file"][accept*="pdf"]');
    const file = new File(["%PDF-1.4"], "asha.pdf", { type: "application/pdf" });
    fireEvent.change(input!, { target: { files: [file] } });
    await waitFor(() => expect(parse).toHaveBeenCalled());
    await waitFor(() => expect(useAppStore.getState().step).toBe("input"));
  };

  it("keeps the file name, which often is the person's name, out of analytics", async () => {
    const capture = vi.fn();
    window.posthog = { capture };
    try {
      await upload();
    } finally {
      delete window.posthog;
    }
    expect(capture.mock.calls.map(([name]) => name)).toContain("pdf_upload_started");
    expect(JSON.stringify(capture.mock.calls)).not.toContain("asha");
  });

  it("doesn't start the waiting time for analysis", async () => {
    await upload();
    expect(getRateLimitRemaining("analyze")).toBe(0);
  });

  it("doesn't cancel a waiting time that is already running when it fails", async () => {
    recordAction("analyze");
    parse.mockRejectedValue(new Error("AI is busy"));
    await upload();
    await waitFor(() => expect(useAppStore.getState().error).toBe("AI is busy"));
    expect(getRateLimitRemaining("analyze")).toBeGreaterThan(0);
  });
});

describe("the guide", () => {
  it("opens by itself on a computer", async () => {
    render(<App />);
    await waitFor(() => expect(guide()).toBeInTheDocument(), { timeout: 3000 });
  });

  it("waits to be asked on a phone, then stops offering", async () => {
    setScreen(390);
    render(<App />);
    await wait(1100);
    expect(guide()).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show me around" }));
    await waitFor(() => expect(guide()).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Close guide" }));
    expect(guide()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show me around" })).not.toBeInTheDocument();
  });

  it("doesn't open over sign-in once a tool has been chosen", async () => {
    visit("/app/?mode=ats&from=landing");
    vi.useFakeTimers();
    render(<App />);
    act(() => void vi.advanceTimersByTime(10_100)); // past the 10 s "opening sign-in" state
    act(() => void vi.advanceTimersByTime(1_000)); // and past the guide's own delay
    vi.useRealTimers();
    await wait(50);
    expect(guide()).not.toBeInTheDocument();
  });
});

describe("asking for feedback on the score screen", () => {
  const openScore = () => act(() => useAppStore.setState({ resumeData: createEmptyResume(), step: "score" }));
  const panel = () => screen.queryByLabelText("Feedback and Ratings");

  it("skips the first score on a phone, then may ask", async () => {
    setScreen(390);
    auth.user = USER;
    render(<App />);
    await wait(50);
    openScore();
    expect(panel()).not.toBeInTheDocument();
    act(() => useAppStore.setState({ step: "input" }));
    openScore();
    expect(panel()).toBeInTheDocument();
  });

  it("waits for the guide on a computer", async () => {
    auth.user = USER;
    render(<App />);
    await wait(50);
    openScore();
    act(() => useAppStore.setState({ step: "input" }));
    openScore();
    expect(panel()).not.toBeInTheDocument();
  });
});
