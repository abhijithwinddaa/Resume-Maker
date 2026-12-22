/* Carries a resume from the instant check into the app, so nobody uploads it
   twice. It stays in this browser tab, and survives the page load that Google
   sign-in causes. */

const STORAGE_KEY = "resume-maker:checked-resume";
const MAX_AGE = 30 * 60 * 1000;

export interface CheckedResume {
  text: string;
  links: string[];
  fileName: string | null;
}

export function saveCheckedResume(resume: CheckedResume, now: number): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...resume, at: now }));
  } catch {
    // Storage blocked or full: they add the file again in the app.
  }
}

export function readCheckedResume(now: number): CheckedResume | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved.text !== "string" || !saved.text.trim()) return null;
    if (!(now - saved.at <= MAX_AGE)) return null;
    return {
      text: saved.text,
      links: Array.isArray(saved.links) ? saved.links.filter((l: unknown) => typeof l === "string") : [],
      fileName: typeof saved.fileName === "string" ? saved.fileName : null,
    };
  } catch {
    return null;
  }
}

export function clearCheckedResume(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}
