import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPendingMode, savePendingMode } from "../utils/pendingMode";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

describe("pending mode", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("survives the page reload that Google sign-in causes", () => {
    savePendingMode("ats", NOW);
    expect(readPendingMode(NOW + 2 * MINUTE)).toBe("ats");
  });

  it("is forgotten once the choice has been used", () => {
    savePendingMode("edit", NOW);
    savePendingMode(null, NOW);
    expect(readPendingMode(NOW)).toBeNull();
  });

  it("is forgotten after half an hour", () => {
    savePendingMode("create", NOW);
    expect(readPendingMode(NOW + 29 * MINUTE)).toBe("create");
    expect(readPendingMode(NOW + 31 * MINUTE)).toBeNull();
  });

  it("ignores anything it didn't write", () => {
    for (const raw of ["not json", "null", '{"mode":"admin","at":1800000000000}', '{"mode":"ats"}']) {
      sessionStorage.setItem("resume-maker:pending-mode", raw);
      expect(readPendingMode(NOW)).toBeNull();
    }
  });

  it("does nothing when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => savePendingMode("ats", NOW)).not.toThrow();
    expect(readPendingMode(NOW)).toBeNull();
  });
});
