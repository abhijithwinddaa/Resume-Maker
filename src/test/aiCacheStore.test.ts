import { describe, expect, it } from "vitest";
import { createEmptyResume } from "../types/resume";
import { buildRewriteCacheKey, isCacheExpired } from "../server/aiCacheStore";

describe("server AI cache helpers", () => {
  const resume = createEmptyResume();
  const key = (over: { summary?: string; job?: string; iteration?: number; version?: string } = {}) =>
    buildRewriteCacheKey(
      "jd",
      { ...resume, summary: over.summary ?? "" },
      over.job ?? "Full-stack engineer",
      over.iteration ?? 1,
      over.version ?? "v2",
    );

  it("builds the same rewrite key for the same request", () => {
    expect(key()).toBe(key());
    expect(key().startsWith("rewrite:v2:jd:")).toBe(true);
  });

  it("changes the key with the resume, job, round or prompt", () => {
    const keys = [key(), key({ summary: "Hi" }), key({ job: "Tester" }), key({ iteration: 2 }), key({ version: "v3" })];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("treats past timestamps as expired", () => {
    const now = Date.now();
    expect(isCacheExpired(new Date(now - 1000).toISOString(), now)).toBe(true);
    expect(isCacheExpired(new Date(now + 1000).toISOString(), now)).toBe(false);
  });
});
