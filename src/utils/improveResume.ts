import { scoreResume } from "../scoring/scoreResume";
import type { RewriteResumeRequest, RewriteResumeResponse } from "../types/serverAI";
import type { ResumeData } from "../types/resume";
import { loadPrivacySettings } from "../types/privacySettings";
import { postServerAIRequest } from "./aiService";

export interface Improvement {
  resume: ResumeData;
  score: number;
}

/**
 * Asks the AI to rewrite the resume, and keeps the rewrite only if our own
 * score says it is no worse. The AI writes; it never decides how good its work
 * is. One round at a time: a second one would build on wording the person
 * hasn't approved yet, and small inventions would add up.
 */
export async function improveResume(
  resumeData: ResumeData,
  jobDescription: string,
  signal?: AbortSignal,
): Promise<Improvement> {
  const response = await postServerAIRequest<RewriteResumeRequest, RewriteResumeResponse>(
    "/api/optimize/rewrite",
    {
      resumeData,
      ...(jobDescription ? { mode: "jd", jobDescription } : { mode: "self" }),
      iteration: 1,
      cacheAllowed: loadPrivacySettings().cacheAIResponses,
    },
    signal,
  );
  const before = scoreResume(resumeData, jobDescription).total;
  const score = scoreResume(response.resumeData, jobDescription).total;
  return score < before ? { resume: resumeData, score: before } : { resume: response.resumeData, score };
}
