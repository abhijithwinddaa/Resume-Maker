import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackEventSpy = vi.hoisted(() => vi.fn());
vi.mock("../utils/analytics", () => ({ trackEvent: trackEventSpy }));

import { buildEscapeUrl, detectInAppBrowser } from "../inAppBrowser/detect";
import { mountInAppBar } from "../inAppBrowser/bar";

const IG_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A146B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android (34/14; 450dpi; 1080x2408; samsung; SM-A146B; en_IN)";
const IG_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.30.109 (iPhone14,5; iOS 18_1; en_IN)";
const FB_ANDROID =
  "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]";
const FB_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0]";
const THREADS_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Barcelona 350.0.0.0 Android (34/14)";
const LINKEDIN_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.1";

const NORMAL_BROWSERS = {
  "Chrome on Android":
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "Safari on iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "the installed app on an iPhone home screen":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  "Samsung Internet":
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  "Chrome on Windows":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectInAppBrowser", () => {
  it.each([
    [IG_ANDROID, "Instagram", "android"],
    [IG_IPHONE, "Instagram", "ios"],
    [FB_ANDROID, "Facebook", "android"],
    [FB_IPHONE, "Facebook", "ios"],
    [THREADS_ANDROID, "Threads", "android"],
    [LINKEDIN_IPHONE, "LinkedIn", "ios"],
  ])("recognises %s", (ua, app, platform) => {
    expect(detectInAppBrowser(ua)).toEqual({ app, platform });
  });

  it.each(Object.entries(NORMAL_BROWSERS))("leaves %s alone", (_name, ua) => {
    expect(detectInAppBrowser(ua)).toBeNull();
  });
});

describe("buildEscapeUrl", () => {
  const page = "https://resume.batturaj.in/?utm_source=instagram&utm_medium=social#faq";

  it("asks Android to open the page in the default browser, keeping campaign tags", () => {
    expect(buildEscapeUrl({ app: "Instagram", platform: "android" }, page)).toBe(
      "intent://resume.batturaj.in/?utm_source=instagram&utm_medium=social#Intent;scheme=https;action=android.intent.action.VIEW;end",
    );
  });

  it("uses Instagram's own link on iPhone", () => {
    expect(buildEscapeUrl({ app: "Instagram", platform: "ios" }, page)).toBe(
      `instagram://extbrowser/?url=${encodeURIComponent(page)}`,
    );
  });

  it("has no link where none is known to work", () => {
    expect(buildEscapeUrl({ app: "Facebook", platform: "ios" }, page)).toBeNull();
    expect(buildEscapeUrl({ app: "LinkedIn", platform: "android" }, page)).toBeNull();
  });

  it("does not offer an Android link for a non-https page", () => {
    expect(
      buildEscapeUrl({ app: "Instagram", platform: "android" }, "http://localhost:5174/"),
    ).toBeNull();
  });
});

describe("mountInAppBar", () => {
  const href = "https://resume.batturaj.in/app/?mode=ats";
  let host: HTMLDivElement;
  const mount = (ua: string, surface: "landing" | "app" = "app") =>
    mountInAppBar(host, { surface, ua, href });
  const button = (name: RegExp) =>
    [...host.querySelectorAll<HTMLElement>("a,button")].find((el) =>
      name.test(el.getAttribute("aria-label") || el.textContent || ""),
    );

  beforeEach(() => {
    sessionStorage.clear();
    trackEventSpy.mockClear();
    host = document.createElement("div");
    document.body.append(host);
  });
  afterEach(() => {
    host.remove();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "clipboard");
    Reflect.deleteProperty(document, "execCommand");
  });

  it("shows nothing in a normal browser", () => {
    mount(NORMAL_BROWSERS["Chrome on Android"]);
    expect(host.childElementCount).toBe(0);
    expect(trackEventSpy).not.toHaveBeenCalled();
  });

  it("names the app, says what breaks, and links out", () => {
    mount(IG_ANDROID);
    expect(host.textContent).toMatch(/inside Instagram/);
    expect(host.textContent).toMatch(/Google sign-in and downloads/);
    expect(button(/open in browser/i)?.getAttribute("href")).toMatch(/^intent:\/\/resume/);
    expect(trackEventSpy).toHaveBeenCalledWith("in_app_browser_shown", {
      app: "Instagram",
      platform: "android",
      surface: "app",
    });
  });

  it("explains the manual way only after the link was tried", () => {
    mount(IG_IPHONE);
    const hint = host.querySelector<HTMLElement>("[data-in-app-hint]")!;
    expect(hint.hidden).toBe(true);
    const link = button(/open in browser/i)!;
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toMatch(/menu/i);
  });

  it("explains the manual way straight away when there is no link", () => {
    mount(FB_IPHONE);
    expect(button(/open in browser/i)).toBeUndefined();
    expect(host.querySelector<HTMLElement>("[data-in-app-hint]")!.hidden).toBe(false);
  });

  it("copies the page address", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    mount(IG_ANDROID);
    button(/copy link/i)!.click();
    await vi.waitFor(() => expect(host.textContent).toMatch(/copied/i));
    expect(writeText).toHaveBeenCalledWith(href);
  });

  it("shows the address to copy by hand when the clipboard is blocked", async () => {
    mount(IG_ANDROID);
    button(/copy link/i)!.click();
    await vi.waitFor(() => expect(host.textContent).toContain(href));
  });

  it("stays closed for this visit, separately on each page", () => {
    mount(IG_ANDROID, "landing");
    button(/close/i)!.click();
    expect(host.childElementCount).toBe(0);

    mount(IG_ANDROID, "landing");
    expect(host.childElementCount).toBe(0);
    // Sign-in happens in the app, so it still warns there.
    mount(IG_ANDROID, "app");
    expect(host.childElementCount).toBe(1);
  });

  it("cleans up after itself", () => {
    const unmount = mount(IG_ANDROID);
    unmount();
    expect(host.childElementCount).toBe(0);
  });
});
