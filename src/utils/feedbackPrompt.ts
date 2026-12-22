import type { FeedbackSubmissionCheckResult } from "../services/feedbackService";
import { shouldAutoPromptShare } from "./sharePrompt";

/**
 * When the app may ask for a review on its own. Reviews are always optional:
 * nothing in the app waits for one.
 */

const LAST_ASKED_KEY = "feedback-prompt-last-at";
const COOLDOWN = 14 * 24 * 60 * 60 * 1000;

export function canPromptForFeedback(now: number): boolean {
  try {
    const lastAsked = Number(localStorage.getItem(LAST_ASKED_KEY));
    return !Number.isFinite(lastAsked) || now - lastAsked >= COOLDOWN;
  } catch {
    // If we can't remember asking, we'd ask every time, so don't ask.
    return false;
  }
}

export function recordFeedbackPrompt(now: number): void {
  try {
    localStorage.setItem(LAST_ASKED_KEY, String(now));
  } catch {
    // Storage blocked: canPromptForFeedback already stays off.
  }
}

/** One request at a time after a download: a first review, otherwise sharing. */
export async function choosePromptAfterExport(
  userId: string | undefined,
  now: number,
  checkSubmitted: (userId: string) => Promise<FeedbackSubmissionCheckResult>,
): Promise<"feedback" | "share" | null> {
  if (userId && canPromptForFeedback(now)) {
    try {
      const status = await checkSubmitted(userId);
      if (!status.hadError && !status.hasSubmitted) return "feedback";
    } catch (error) {
      console.error("Feedback status check failed:", error);
    }
  }
  return shouldAutoPromptShare(now) ? "share" : null;
}
