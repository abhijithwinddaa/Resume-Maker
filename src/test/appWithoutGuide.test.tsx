/* The guide opens by itself, so a guide that can't load must not take the app
   with it. Separate from appFirstVisit because the broken file stays broken. */
import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("../auth", () => ({
  LOCAL_DEV_AUTH: false,
  useAuth: () => ({ getToken: async () => null, isLoaded: true, isSignedIn: false }),
  useUser: () => ({ user: null, isLoaded: true, isSignedIn: false }),
  useClerk: () => ({ status: "ready", openSignIn: vi.fn() }),
  SignedIn: () => null,
  SignedOut: ({ children }: { children: React.ReactNode }) => children,
  ClerkFailed: () => null,
  UserButton: () => null,
}));
vi.mock("../utils/pdfExtractorWorker", () => ({}));
vi.mock("../utils/pdfOcr", () => ({}));
vi.mock("../components/tour/GuidedTour", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

import App from "../App";
import ErrorBoundary from "../components/ErrorBoundary";

it("carries on without the guide when its file can't load", async () => {
  document.querySelectorAll("style").forEach((style) => style.remove());
  localStorage.clear();
  window.matchMedia = ((media: string) => ({
    matches: false,
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});

  render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
  // Wait until it has tried to open the guide, and failed.
  await waitFor(() => expect(logged.mock.calls.flat().join(" ")).toContain("ErrorBoundary"), {
    timeout: 20_000,
  });

  expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /ATS Score and Optimize/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Show guide/ })).not.toBeInTheDocument();
}, 30_000);
