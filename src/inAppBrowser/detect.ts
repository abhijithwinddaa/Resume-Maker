/* ─── In-app browsers ──────────────────────────────────
   Links tapped inside Instagram and similar apps open in the app's own small
   browser. Google refuses to sign people in there, and downloads fail, so we
   help them move to their real browser before they start working.

   Which escape link works where comes from the device tests published at
   github.com/shalanah/inapp-debugger. These apps change without notice, so
   every link is backed up by written steps and a "copy link" button.
   ────────────────────────────────────────────────────── */

export interface InAppBrowser {
  app: "Instagram" | "Facebook" | "Threads" | "LinkedIn" | "Snapchat";
  platform: "android" | "ios";
}

// Named apps only. Generic hints (Android's "wv", a missing "Safari" on
// iPhone) also match our own home-screen app, which works fine.
const APP_TOKENS: ReadonlyArray<[InAppBrowser["app"], RegExp]> = [
  ["Threads", /\bBarcelona\b/],
  ["Instagram", /\bInstagram\b/],
  ["Facebook", /\bFBAN\b|\bFBAV\b|\bFB_IAB\b/],
  ["LinkedIn", /\bLinkedInApp\b/],
  ["Snapchat", /\bSnapchat\b/],
];

const ANDROID_LINK_WORKS = new Set<InAppBrowser["app"]>(["Instagram", "Facebook", "Threads"]);

export function detectInAppBrowser(userAgent: string): InAppBrowser | null {
  const match = APP_TOKENS.find(([, token]) => token.test(userAgent));
  if (!match) return null;
  if (/Android/i.test(userAgent)) return { app: match[0], platform: "android" };
  if (/iPhone|iPad|iPod/i.test(userAgent)) return { app: match[0], platform: "ios" };
  return null;
}

/** A link that opens `href` in the person's own browser, or null if none is known. */
export function buildEscapeUrl(browser: InAppBrowser, href: string): string | null {
  const url = new URL(href);
  if (url.protocol !== "https:") return null;

  if (browser.platform === "android" && ANDROID_LINK_WORKS.has(browser.app)) {
    // The intent's own settings follow "#", so the page's hash can't be kept.
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
  }
  if (browser.platform === "ios" && browser.app === "Instagram") {
    return `instagram://extbrowser/?url=${encodeURIComponent(href)}`;
  }
  return null;
}
