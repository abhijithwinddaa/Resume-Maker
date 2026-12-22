import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  canPromptForFeedback,
  choosePromptAfterExport,
  recordFeedbackPrompt,
} from "../utils/feedbackPrompt";
import { recordShareDismissed } from "../utils/sharePrompt";

const NOW = Date.parse("2026-12-22T10:00:00Z");
const DAY = 86_400_000;
const never = vi.fn().mockResolvedValue({ hasSubmitted: false, hadError: false });

beforeEach(() => {
  localStorage.clear();
  never.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe("canPromptForFeedback", () => {
  it("asks at most once every two weeks", () => {
    expect(canPromptForFeedback(NOW)).toBe(true);
    recordFeedbackPrompt(NOW);
    expect(canPromptForFeedback(NOW + 13 * DAY)).toBe(false);
    expect(canPromptForFeedback(NOW + 14 * DAY)).toBe(true);
  });

  it("does not ask when it could not remember having asked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(canPromptForFeedback(NOW)).toBe(false);
  });
});

describe("choosePromptAfterExport", () => {
  it("asks for feedback after the first download", async () => {
    expect(await choosePromptAfterExport("u1", NOW, never)).toBe("feedback");
    expect(never).toHaveBeenCalledWith("u1");
  });

  it("offers sharing to someone who already left feedback", async () => {
    const done = vi.fn().mockResolvedValue({ hasSubmitted: true, hadError: false });
    expect(await choosePromptAfterExport("u1", NOW, done)).toBe("share");
  });

  it("does not ask again soon, and does not check the server either", async () => {
    recordFeedbackPrompt(NOW - DAY);
    expect(await choosePromptAfterExport("u1", NOW, never)).toBe("share");
    expect(never).not.toHaveBeenCalled();
  });

  it("never asks when the feedback status is unknown", async () => {
    const failed = vi.fn().mockResolvedValue({ hasSubmitted: false, hadError: true });
    expect(await choosePromptAfterExport("u1", NOW, failed)).toBe("share");
    const threw = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await choosePromptAfterExport("u1", NOW, threw)).toBe("share");
  });

  it("stays quiet when both were declined recently", async () => {
    recordFeedbackPrompt(NOW - DAY);
    recordShareDismissed(NOW - DAY);
    expect(await choosePromptAfterExport("u1", NOW, never)).toBeNull();
  });
});
