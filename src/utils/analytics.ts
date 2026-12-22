type AnalyticsProps = Record<
  string,
  string | number | boolean | null | undefined
>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
    posthog?: {
      init?: (...args: unknown[]) => void;
      capture?: (event: string, properties?: AnalyticsProps) => void;
      identify?: (id: string, properties?: AnalyticsProps) => void;
      register?: (properties: AnalyticsProps) => void;
    };
  }
}

const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;
const CLARITY_PROJECT_ID = import.meta.env.VITE_CLARITY_PROJECT_ID;
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST =
  import.meta.env.VITE_POSTHOG_HOST || "https://us.i.posthog.com";
const SITE_URL = import.meta.env.VITE_SITE_URL || "https://resume.batturaj.in";

let analyticsInitialized = false;

/** What session recordings may show. */
type Recording =
  /** Everything: only for pages that show nobody's details. */
  | "full"
  /** Where people click and scroll, with every word hidden. */
  | "text-hidden"
  /** Nothing. Only the events named in our own code are sent. */
  | "off";

const POSTHOG_RECORDING: Record<Recording, object> = {
  full: {},
  "text-hidden": {
    mask_all_text: true,
    mask_all_element_attributes: true,
    session_recording: { maskAllInputs: true, maskTextSelector: "*" },
  },
  off: { autocapture: false, disable_session_recording: true },
};

type PostHogCall =
  | ["capture", string, AnalyticsProps?]
  | ["identify", string, AnalyticsProps?]
  | ["register", AnalyticsProps];

/** Calls made while PostHog loads. Null when there is nothing to wait for. */
let postHogQueue: PostHogCall[] | null = null;

function sendToPostHog(call: PostHogCall): void {
  const [method, ...args] = call;
  (window.posthog?.[method] as ((...args: unknown[]) => void) | undefined)?.(...args);
}

function callPostHog(...call: PostHogCall): void {
  if (postHogQueue) postHogQueue.push(call);
  else sendToPostHog(call);
}

function loadScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(id)) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.id = id;
    script.async = true;
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

function initGoogleAnalytics(): void {
  if (!GA_MEASUREMENT_ID || typeof window === "undefined") return;

  // Set up before the script loads: it works through this queue when it starts,
  // so the first page view isn't lost.
  const queue = (window.dataLayer = window.dataLayer || []);
  window.gtag = function () {
    // Google only reads `arguments` objects and silently skips arrays.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID, {
    anonymize_ip: true,
    send_page_view: false,
  });

  loadScript(
    `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`,
    "ga4-script",
  ).catch((err) => {
    console.warn("[Analytics] GA4 init failed:", err);
  });
}

function initClarity(): void {
  if (!CLARITY_PROJECT_ID || typeof window === "undefined") return;
  if (window.clarity) return;

  ((c: Window & typeof globalThis, l: Document, a: string, i: string) => {
    c[a as "clarity"] =
      c[a as "clarity"] ||
      ((...args: unknown[]) => {
        ((c[a as "clarity"] as unknown as { q?: unknown[][] }).q =
          (c[a as "clarity"] as unknown as { q?: unknown[][] }).q || []).push(
          args,
        );
      });
    const script = l.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${i}`;
    const firstScript = l.getElementsByTagName("script")[0];
    firstScript?.parentNode?.insertBefore(script, firstScript);
  })(window, document, "clarity", CLARITY_PROJECT_ID);
}

function initPostHog(recording: Recording): void {
  if (!POSTHOG_KEY || typeof window === "undefined") return;

  postHogQueue = [];
  void loadScript(`${POSTHOG_HOST}/static/array.js`, "posthog-script")
    .then(() => {
      window.posthog?.init?.(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        capture_pageview: false,
        capture_pageleave: true,
        ...POSTHOG_RECORDING[recording],
      });
      postHogQueue?.forEach(sendToPostHog);
    })
    .catch((err) => {
      console.warn("[Analytics] PostHog init failed:", err);
    })
    .finally(() => {
      postHogQueue = null;
    });
}

export function initAnalytics({ recording = "full" }: { recording?: Recording } = {}): void {
  if (analyticsInitialized || !import.meta.env.PROD) return;
  analyticsInitialized = true;
  initGoogleAnalytics();
  if (recording === "text-hidden") document.body.setAttribute("data-clarity-mask", "true");
  if (recording !== "off") initClarity();
  initPostHog(recording);
}

/** "?utm_source=instagram&…": where a visit came from, and nothing else that
    may be in the address. */
function campaignTags(): string {
  const tags = [...new URLSearchParams(window.location.search)].filter(([name]) => name.startsWith("utm_"));
  return tags.length > 0 ? `?${new URLSearchParams(tags)}` : "";
}

export function trackPageView(path: string, title?: string): void {
  if (typeof window === "undefined") return;

  const pageTitle = title || document.title;
  window.gtag?.("event", "page_view", {
    page_location: `${SITE_URL}${path}${campaignTags()}`,
    page_path: path,
    page_title: pageTitle,
  });
  callPostHog("capture", "page_view", {
    page_path: path,
    page_title: pageTitle,
  });
}

export function trackEvent(
  name: string,
  properties: AnalyticsProps = {},
): void {
  if (typeof window === "undefined") return;
  window.gtag?.("event", name, properties);
  window.clarity?.("event", name);
  callPostHog("capture", name, properties);
}

export function identifyAnalyticsUser(
  id: string,
  properties: AnalyticsProps = {},
): void {
  if (typeof window === "undefined") return;
  window.gtag?.("set", "user_properties", properties);
  callPostHog("identify", id, properties);
  callPostHog("register", { user_id: id, ...properties });
}
