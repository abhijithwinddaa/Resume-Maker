/* The tool someone picked before signing in. Google sign-in leaves the page and
   comes back to a fresh load, so the choice has to outlive the page. */

import type { AppMode } from "../store/appStore";
import { isDeepLinkMode } from "./appEntry";

const STORAGE_KEY = "resume-maker:pending-mode";
/** Long enough to sign in; short enough not to surprise someone hours later. */
const MAX_AGE = 30 * 60 * 1000;

export function savePendingMode(mode: AppMode, now: number): void {
  try {
    if (mode) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, at: now }));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the choice still works when sign-in doesn't reload.
  }
}

export function readPendingMode(now: number): AppMode {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || !isDeepLinkMode(saved.mode)) return null;
    return now - saved.at <= MAX_AGE ? saved.mode : null;
  } catch {
    return null;
  }
}
