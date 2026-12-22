import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const upsertSpy = vi.hoisted(() => vi.fn());
const loadMineSpy = vi.hoisted(() => vi.fn());
vi.mock("../utils/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("../services/feedbackService", () => ({
  loadAdminFeedbackQueue: vi.fn().mockResolvedValue([]),
  loadMyFeedback: loadMineSpy,
  loadPublicFeedback: vi.fn().mockResolvedValue([]),
  moderateFeedback: vi.fn(),
  replyToFeedback: vi.fn(),
  upsertMyFeedback: upsertSpy,
}));
vi.mock("../services/popularityService", async () => {
  const { emptyPopularitySnapshot } = await import("../types/feedback");
  return {
    loadPopularitySnapshot: vi.fn().mockResolvedValue(emptyPopularitySnapshot),
    subscribeToPopularity: () => () => {},
  };
});

import FeedbackPanel from "../components/FeedbackPanel";

async function open(props: Partial<React.ComponentProps<typeof FeedbackPanel>> = {}) {
  const onClose = vi.fn();
  await act(async () => {
    render(
      <FeedbackPanel
        onClose={onClose}
        userId="u1"
        userEmail="a@example.com"
        isAdmin={false}
        initialTab="my"
        {...props}
      />,
    );
  });
  return onClose;
}
const filledStars = () =>
  screen.getAllByRole("button", { name: /^rate \d star/i }).filter((b) => b.classList.contains("filled"));
const write = (value: string) =>
  fireEvent.change(screen.getByLabelText(/^feedback$/i), { target: { value } });
const submit = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /submit feedback/i }));
  });

beforeEach(() => {
  loadMineSpy.mockReset().mockResolvedValue(null);
  upsertSpy
    .mockReset()
    .mockImplementation(async (f) => ({ id: "f1", rating: f.rating, comment: f.comment, is_public: f.isPublic, status: "approved" }));
});
afterEach(cleanup);

describe("a new review", () => {
  it("starts with no stars chosen and nothing made public", async () => {
    await open();
    expect(filledStars()).toHaveLength(0);
    expect(screen.getByRole("checkbox", { name: /publicly/i })).not.toBeChecked();
  });

  it("asks for a rating instead of assuming one", async () => {
    await open();
    write("The live preview helped me a lot");
    await submit();
    expect(upsertSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/choose a star rating/i)).toBeInTheDocument();
  });

  it("sends exactly what the person chose", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Rate 2 stars" }));
    write("Upload failed twice on my phone");
    await submit();
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 2, isPublic: false }),
    );
    expect(screen.queryByText(/visible in the community/i)).not.toBeInTheDocument();
    expect(screen.getByText(/only the team can see it/i)).toBeInTheDocument();
  });

  it("says it is public only when it is", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Rate 4 stars" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /publicly/i }));
    write("Good, wants more templates");
    await submit();
    expect(screen.getByText(/visible in the community/i)).toBeInTheDocument();
  });
});

describe("after a download", () => {
  it("asks politely and can be skipped", async () => {
    const onClose = await open({ askedAfterDownload: true });
    expect(screen.getByText(/did .* help/i)).toBeInTheDocument();
    expect(screen.queryByText(/unlock/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /not now/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("does not show the skip button when the person opened it", async () => {
    await open();
    expect(screen.queryByRole("button", { name: /not now/i })).not.toBeInTheDocument();
  });
});

it("still shows a saved review for editing", async () => {
  loadMineSpy.mockResolvedValue({ id: "f1", rating: 3, comment: "It was okay overall", is_public: true });
  await open();
  expect(filledStars()).toHaveLength(3);
  expect(screen.getByRole("checkbox", { name: /publicly/i })).toBeChecked();
});
