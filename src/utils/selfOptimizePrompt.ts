import type { ResumeData } from "../types/resume.js";
import type { InstantCheck } from "../scoring/instantCheck.js";
import {
  buildMatchReport,
  buildOptimizationWritingContract,
  OPTIMIZE_PROMPT_VERSION,
  buildUntrustedNote,
  wrapUntrusted,
} from "./optimizePromptShared.js";

/**
 * Builds a prompt for AI-based self-optimization — no JD required.
 * Improves the resume based on general best practices: stronger bullets,
 * clearer structure, and industry keyword enrichment.
 */
export function buildSelfOptimizePrompt(
  resumeData: ResumeData,
  check: InstantCheck,
  iteration: number,
): string {
  const writingContract = buildOptimizationWritingContract();

  return `You are an expert resume optimizer. This is optimization iteration #${iteration}.
Prompt version: ${OPTIMIZE_PROMPT_VERSION}.
There is NO specific job description — you are optimizing for GENERAL best practices and ATS readiness.

## CONTEXT
The resume was scored on its writing and basics and got **${check.total}/100**.
Improve it only through truthful edits. A lower score on an honest resume beats a
higher score on one the candidate cannot defend in an interview.
${buildUntrustedNote()}

${buildMatchReport(resumeData, check)}

## WRITING CONTRACT
${writingContract}

## CRITICAL INSTRUCTIONS
1. **Bring out what is already there** — name the tools, skills and results an entry already mentions, clearly and early in its bullets.
2. **Never add a tool, platform or skill** the same entry doesn't mention — not in bullets, not in its tech stack. Never add one to the summary or skills that the resume doesn't mention at all. Any line that does is thrown away.
3. **Improve the writing** as the report asks — when it can be done truthfully.
4. **Use accurate action verbs** — Built, Designed, Implemented, Optimized, Deployed, Reduced, Automated, etc. Use Led, Architected, Scaled or Owned only when the original supports that level; keep "helped"/"contributed" roles as such.
5. **Never introduce a number** — reuse the metrics, counts, and years already in the resume. Do not estimate, round up, or add new percentages, user counts, or years of experience.
6. **Summary** — Two short sentences built only from what the resume says. Describe the candidate by their degree or a role they have held, never by a job title they haven't had. Name skills as skills; don't say what they were used for unless an entry says so.
7. **Keep it truthful** — Rephrase and enhance, but don't fabricate experience.
8. **Education & Contact** — Keep as-is. NEVER remove or change any URLs/links.
9. **The resume MUST fit on a single page** — Be concise. Each bullet point should be 1-2 lines max.
10. **Truthfulness outranks keyword coverage** — when the two conflict, keep the resume honest.
11. **Experience section** — If present, optimize bullets with stronger action verbs and the resume's existing metrics, using the writing contract.
12. **sectionOrder** — Keep the same section order.
13. **PRESERVE ALL LINKS** — Keep ALL githubLink, liveLink, linkedin, github, portfolio, and certificate link values EXACTLY as they are. Never empty or modify URLs.
14. **Output ONLY valid JSON** — No markdown, no code fences, no explanation.

## RESUME JSON SCHEMA
{
  "contact": { "name": string, "phone": string, "email": string, "linkedin": string, "github": string, "portfolio": string },
  "summary": string,
  "education": [{ "university": string, "location": string, "degree": string, "yearRange": string, "cgpa": string }],
  "experience": [{ "company": string, "role": string, "location": string, "dateRange": string, "bullets": [string] }],
  "showExperience": boolean,
  "projects": [{ "title": string, "githubLink": string, "liveLink": string, "techStack": string, "bullets": [string] }],
  "skills": [{ "label": string, "skills": string }],
  "achievements": [{ "text": string, "githubLink": string }],
  "certificates": [{ "name": string, "description": string, "link": string }],
  "showCertificates": boolean,
  "sectionOrder": ["summary", "education", "experience", "projects", "skills", "achievements", "certificates"]
}

## CURRENT RESUME DATA
${wrapUntrusted("resume", JSON.stringify(resumeData, null, 2))}

## OUTPUT
Return ONLY the rewritten resume as a valid JSON object. No other text.`;
}
