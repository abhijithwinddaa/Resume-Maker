/* What leaves the site for Google Analytics, PostHog and Clarity. The scripts
   themselves never load here: tests fire their load and error events. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Analytics = typeof import("../utils/analytics");
type PostHog = NonNullable<Window["posthog"]>;

const script = (id: string) => document.getElementById(id) as HTMLScriptElement;
const settled = () => new Promise((done) => setTimeout(done, 0));
/** Google's queue as plain arrays, without the start time. */
const google = () => (window.dataLayer ?? []).map((call) => Array.from(call as ArrayLike<unknown>));

async function start(options?: Parameters<Analytics["initAnalytics"]>[0]): Promise<Analytics> {
  vi.resetModules();
  const analytics = await import("../utils/analytics");
  analytics.initAnalytics(options);
  return analytics;
}

function loadPostHog() {
  const calls: unknown[][] = [];
  const log = (name: string) => (...args: unknown[]) => void calls.push([name, ...args]);
  window.posthog = { init: log("init"), capture: log("capture"), identify: log("identify"), register: log("register") } as PostHog;
  script("posthog-script").dispatchEvent(new Event("load"));
  return calls;
}

beforeEach(() => {
  vi.stubEnv("PROD", true);
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  vi.stubEnv("VITE_CLARITY_PROJECT_ID", "clarity-test");
  vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  document.head.innerHTML = "<script></script>";
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete window.dataLayer;
  delete window.gtag;
  delete window.clarity;
  delete window.posthog;
  document.body.removeAttribute("data-clarity-mask");
});

describe("Google Analytics", () => {
  it("gets its calls in the only form it understands", async () => {
    await start();
    // Google's script silently skips plain arrays.
    const kinds = window.dataLayer!.map((call) => Object.prototype.toString.call(call));
    expect(new Set(kinds)).toEqual(new Set(["[object Arguments]"]));
  });

  it("counts a page view made before its script has loaded, after its setup", async () => {
    const { trackPageView } = await start();
    trackPageView("/");
    expect(google().map((call) => call.slice(0, 2))).toEqual([
      ["js", expect.any(Date)],
      ["config", "G-TEST"],
      ["event", "page_view"],
    ]);
  });

  it("learns which reel a visit came from, and nothing else from the address", async () => {
    window.history.replaceState(null, "", "/check/?utm_source=instagram&utm_campaign=reel5&role=tester&token=secret");
    const { trackPageView } = await start();
    trackPageView("/check/");
    const [, , view] = google()[2] as [string, string, { page_location: string }];
    expect(view.page_location).toMatch(/\/check\/\?utm_source=instagram&utm_campaign=reel5$/);
  });
});

describe("PostHog", () => {
  it("gets what happened before it loaded, in order", async () => {
    const { trackPageView, trackEvent, identifyAnalyticsUser } = await start();
    trackPageView("/");
    trackEvent("landing_campaign_attribution", { utm_campaign: "reel5" });
    identifyAnalyticsUser("user-1");
    const calls = loadPostHog();
    await settled();
    trackEvent("later");
    expect(calls.map(([name, first]) => [name, first])).toEqual([
      ["init", "phc_test"],
      ["capture", "page_view"],
      ["capture", "landing_campaign_attribution"],
      ["identify", "user-1"],
      ["register", { user_id: "user-1" }],
      ["capture", "later"],
    ]);
  });

  it("doesn't break the page when it is blocked", async () => {
    const { trackEvent } = await start();
    trackEvent("before");
    script("posthog-script").dispatchEvent(new Event("error"));
    await settled();
    expect(() => trackEvent("after")).not.toThrow();
  });
});

describe("what recordings may show", () => {
  const optionsSent = async () => {
    const calls = loadPostHog();
    await settled();
    return calls[0][2] as Record<string, unknown>;
  };
  const clarityLoads = () => document.head.innerHTML.includes("clarity.ms");

  it("hides all text in the app, where resumes are", async () => {
    await start({ recording: "text-hidden" });
    expect(clarityLoads()).toBe(true);
    expect(document.body.getAttribute("data-clarity-mask")).toBe("true");
    expect(await optionsSent()).toMatchObject({
      mask_all_text: true,
      mask_all_element_attributes: true,
      session_recording: { maskAllInputs: true, maskTextSelector: "*" },
    });
  });

  it("records nothing on the instant check", async () => {
    await start({ recording: "off" });
    expect(clarityLoads()).toBe(false);
    expect(await optionsSent()).toMatchObject({ autocapture: false, disable_session_recording: true });
  });

  it("stays normal on the landing page, which shows nobody's details", async () => {
    await start();
    expect(clarityLoads()).toBe(true);
    expect(document.body.hasAttribute("data-clarity-mask")).toBe(false);
  });
});

it("sends nothing while developing", async () => {
  vi.stubEnv("PROD", false);
  const { trackEvent } = await start();
  trackEvent("anything");
  expect(window.dataLayer).toBeUndefined();
  expect(document.getElementById("ga4-script")).toBeNull();
});
