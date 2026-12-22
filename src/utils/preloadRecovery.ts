/* ─── Lazy file recovery ───────────────────────────────
   A deployment replaces the app's lazy-loaded files, so a tab opened before it
   asks for files that are gone. Reloading fixes that. It doesn't fix a file
   that can't load at all (blocked, or a broken connection), so each build gets
   one reload per tab; after that the error goes to whoever asked for the file.
   ────────────────────────────────────────────────────── */

const RELOADED_BUILD_KEY = "resume-maker-preload-recovered";

let optionalImportsRunning = 0;

/** Loads a file the app can do without: if it fails, the page is not reloaded. */
export async function importOptional<T>(load: () => Promise<T>): Promise<T> {
  optionalImportsRunning += 1;
  try {
    return await load();
  } finally {
    optionalImportsRunning -= 1;
  }
}

function claimReload(buildId: string): boolean {
  if (optionalImportsRunning > 0) return false;
  try {
    if (sessionStorage.getItem(RELOADED_BUILD_KEY) === buildId) return false;
    sessionStorage.setItem(RELOADED_BUILD_KEY, buildId);
    return true;
  } catch {
    // Without storage we couldn't tell a first reload from an endless one.
    return false;
  }
}

/**
 * @param buildId changes with every deployment, e.g. the entry file's hashed URL
 * @returns a function that removes the listener
 */
export function installPreloadRecovery(
  buildId: string,
  reload: () => void = () => window.location.reload(),
): () => void {
  const onPreloadError = (event: Event) => {
    if (!claimReload(buildId)) return;
    event.preventDefault();
    reload();
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
