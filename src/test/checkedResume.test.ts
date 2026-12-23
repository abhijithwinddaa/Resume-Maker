import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCheckedResume, readCheckedResume, saveCheckedResume } from "../utils/checkedResume";

const RESUME = {
  text: "Asha Rao\nPython",
  links: ["https://github.com/asha"],
  fileName: "asha.pdf",
  role: "data-analyst",
  jobPost: "",
};
const MINUTE = 60 * 1000;

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("the resume carried from the check into the app", () => {
  it("is there until it is used", () => {
    saveCheckedResume(RESUME, 0);
    expect(readCheckedResume(5 * MINUTE)).toEqual(RESUME);
    clearCheckedResume();
    expect(readCheckedResume(5 * MINUTE)).toBeNull();
  });

  it("is forgotten after half an hour", () => {
    saveCheckedResume(RESUME, 0);
    expect(readCheckedResume(31 * MINUTE)).toBeNull();
  });

  it("ignores anything damaged", () => {
    for (const value of ["{", "null", '{"text":5,"at":0}', '{"text":"  ","at":0}', '{"text":"Asha"}']) {
      sessionStorage.setItem("resume-maker:checked-resume", value);
      expect(readCheckedResume(0)).toBeNull();
    }
  });

  it("doesn't break the page when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => saveCheckedResume(RESUME, 0)).not.toThrow();
    expect(readCheckedResume(0)).toBeNull();
  });
});
