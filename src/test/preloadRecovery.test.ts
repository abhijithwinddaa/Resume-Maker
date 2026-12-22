import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importOptional, installPreloadRecovery } from "../utils/preloadRecovery";

/** What Vite does when a lazy file fails to load: true means "error swallowed". */
function failToLoad(): boolean {
  return !window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
}

describe("preload recovery", () => {
  let uninstall: (() => void) | undefined;
  const boot = (buildId: string) => {
    uninstall?.();
    const reload = vi.fn();
    uninstall = installPreloadRecovery(buildId, reload);
    return reload;
  };

  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    vi.restoreAllMocks();
  });

  it("reloads once when a deployment has replaced the file", () => {
    const reload = boot("/assets/app-old.js");
    expect(failToLoad()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again when the same build still can't load it", () => {
    boot("/assets/app-1.js");
    failToLoad();
    // The page comes back with the same build, five times over.
    for (let load = 0; load < 5; load += 1) {
      const reload = boot("/assets/app-1.js");
      expect(failToLoad()).toBe(false); // the real error reaches the app
      expect(reload).not.toHaveBeenCalled();
    }
  });

  it("recovers again after the next deployment", () => {
    boot("/assets/app-1.js");
    failToLoad();
    const reload = boot("/assets/app-2.js");
    failToLoad();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("never reloads when storage is blocked, because it couldn't tell when to stop", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const reload = boot("/assets/app-1.js");
    expect(failToLoad()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("never reloads for a file the app can do without", async () => {
    const reload = boot("/assets/app-1.js");
    await expect(
      importOptional(async () => {
        failToLoad();
        throw new Error("blocked by an extension");
      }),
    ).rejects.toThrow("blocked by an extension");
    expect(reload).not.toHaveBeenCalled();

    // The next failure of a needed file still recovers.
    failToLoad();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
