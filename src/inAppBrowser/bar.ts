import { trackEvent } from "../utils/analytics";
import { buildEscapeUrl, detectInAppBrowser } from "./detect";
import "./bar.css";

/* Plain DOM, because the landing page has no React and both pages need it. */

interface InAppBarOptions {
  surface: "landing" | "app";
  ua?: string;
  href?: string;
}

const closedKey = (surface: string) => `resume-maker:in-app-bar-closed:${surface}`;

function wasClosed(surface: string): boolean {
  try {
    return sessionStorage.getItem(closedKey(surface)) === "1";
  } catch {
    return false;
  }
}

function rememberClosed(surface: string): void {
  try {
    sessionStorage.setItem(closedKey(surface), "1");
  } catch {
    // Storage blocked: the bar simply comes back on the next page load.
  }
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Shows the bar inside `host` when needed. Returns a function that removes it. */
export function mountInAppBar(host: HTMLElement, options: InAppBarOptions): () => void {
  const { surface, ua = navigator.userAgent, href = window.location.href } = options;
  const browser = detectInAppBrowser(ua);
  if (!browser || wasClosed(surface)) return () => {};

  const details = { app: browser.app, platform: browser.platform, surface };
  const bar = element("aside", "in-app-bar");
  bar.setAttribute("aria-label", "Open in your browser");

  bar.append(
    element(
      "p",
      "in-app-bar-text",
      `Google sign-in and downloads don't work inside ${browser.app}. Open this page in your own browser first.`,
    ),
  );

  const hint = element(
    "p",
    "in-app-bar-hint",
    `Open the menu (${browser.platform === "ios" ? "⋯" : "⋮"}) at the top of the screen, then choose "Open in browser".`,
  );
  hint.dataset.inAppHint = "";
  hint.setAttribute("role", "status");

  const actions = element("div", "in-app-bar-actions");
  const escapeUrl = buildEscapeUrl(browser, href);
  if (escapeUrl) {
    const open = element("a", "in-app-bar-open", "Open in browser");
    open.href = escapeUrl;
    open.addEventListener("click", () => {
      trackEvent("in_app_browser_open_clicked", details);
      // If the app ignores the link nothing visible happens, so say what to do.
      hint.hidden = false;
    });
    actions.append(open);
    hint.hidden = true;
  }

  const copy = element("button", "in-app-bar-copy", "Copy link");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    const copied = await copyText(href);
    trackEvent("in_app_browser_copy_clicked", { ...details, copied });
    hint.hidden = false;
    hint.textContent = copied
      ? "Link copied. Paste it into Chrome or Safari."
      : `Press and hold to copy: ${href}`;
  });
  actions.append(copy);

  const close = element("button", "in-app-bar-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.addEventListener("click", () => {
    rememberClosed(surface);
    trackEvent("in_app_browser_closed", details);
    bar.remove();
  });

  bar.append(actions, hint, close);
  host.append(bar);
  trackEvent("in_app_browser_shown", details);
  return () => bar.remove();
}
