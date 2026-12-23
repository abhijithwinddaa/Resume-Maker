import { flushServerErrors } from "../../src/server/errorReporting.js";
import { callServerAI } from "../../src/server/aiRuntime.js";
import { redactContactForAI } from "../../src/server/aiRedaction.js";
import { extractJSON } from "../../src/server/aiParsing.js";
import { isItemGrounded, knownTermsFromText, ungroundedTerms } from "../../src/server/groundedTerms.js";
import { hardSkillsIn } from "../../src/scoring/evidence.js";
import { findEntry } from "../../src/scoring/taxonomy.js";
import { tokenize } from "../../src/scoring/text.js";
import { numbersGrounded } from "../../src/utils/quantify.js";
import type { ResumeData } from "../../src/types/resume.js";
import { authenticateClerkRequest } from "../../src/server/requestAuth.js";
import {
  checkAIRateLimit,
  rateLimitedResponse,
} from "../../src/server/rateLimit.js";
import { isRequestTooLarge } from "../../src/server/requestUtils.js";
import {
  isNodeResponse,
  sendNodeResponse,
  toWebRequest,
} from "../../src/server/httpAdapter.js";

import {
  readJsonObject,
  safeErrorResponse,
  optionalString,
  stringArray,
  readResumeData,
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_KEYWORD_ITEMS,
  MAX_KEYWORD_CHARS,
} from "../../src/server/requestValidation.js";

const MAX_REQUEST_BYTES = 256_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

const SYSTEM_PROMPT = `You are an expert ATS resume consultant. Your task is to analyze a candidate's resume and identify exactly where each missing keyword can be naturally inserted into their Experience or Projects sections.

For each missing keyword provided, examine the resume's experience and projects entries. Suggest a change only where the entry already shows evidence the candidate used that keyword — the same tool under another name, a direct synonym, or work that plainly is that thing. Never place a keyword the resume gives no sign of; the candidate must be able to defend every line in an interview.

Rules:
- Suggest MAX 2 placements per keyword. If no entry shows evidence for it, return an empty array for that keyword.
- Only suggest placements in "experience" or "projects" sections.
- Only rewrite an existing bullet whose own words show the evidence. Preserve its meaning and metrics, just integrate the keyword naturally. Never write a new bullet.
- Never name another tool or skill in the rewrite that the same entry doesn't already mention.
- Never introduce a number (metric, percentage, count, duration) that does not already appear in the resume.
- The "reason" field must be a one-sentence explanation of why this placement works.
- Output ONLY valid JSON matching the schema below. No markdown, no code fences, no extra text.

Response schema:
{
  "suggestions": {
    "keyword_string": [
      {
        "section": "experience" | "projects",
        "index": number,
        "editType": "rewrite",
        "bulletIndex": number,
        "originalText": "string",
        "suggestedText": "string",
        "keyword": "string",
        "reason": "string"
      }
    ]
  }
}`;

const SECTIONS = ["experience", "projects"] as const;
type PlacementSection = (typeof SECTIONS)[number];

interface PlacementSuggestion {
  section: PlacementSection;
  index: number;
  editType: "rewrite";
  bulletIndex: number;
  originalText: string;
  suggestedText: string;
  keyword: string;
  reason: string;
}

/** "pandas" is a tool, although it is written like an ordinary word. */
const isLowercaseTool = (keyword: string) => /^[a-z]/.test(findEntry(tokenize(keyword).join(" "))?.name ?? "");

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Keep only suggestions that rewrite a real bullet and add nothing the same
 * job or project does not already show: no numbers, tools or other skills. The
 * suggestion's own keyword is allowed when it describes the work ("data
 * cleaning"), but a tool's name must already be there. Which tool was used is
 * something only the person knows.
 */
export function validateKeywordSuggestions(
  raw: unknown,
  resume: ResumeData,
): Record<string, PlacementSuggestion[]> {
  const result: Record<string, PlacementSuggestion[]> = {};
  if (!raw || typeof raw !== "object") return result;

  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    result[key] = [];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const s = item as Record<string, unknown>;
      if (!SECTIONS.includes(s.section as PlacementSection)) continue;
      const section = s.section as PlacementSection;
      const entries = (resume[section] || []) as Array<{
        bullets?: string[];
        title?: string;
        role?: string;
        techStack?: string;
      }>;
      const index = s.index;
      if (typeof index !== "number" || !Number.isInteger(index)) continue;
      const entry = entries[index];
      if (!entry) continue;
      const bullets = Array.isArray(entry.bullets) ? entry.bullets : [];

      // A new line has no line of the person's behind it, so it would be a guess.
      if (s.editType !== "rewrite") continue;
      const bulletIndex = typeof s.bulletIndex === "number" ? s.bulletIndex : -1;
      if (typeof s.suggestedText !== "string" || !s.suggestedText.trim()) continue;
      const originalText = typeof s.originalText === "string" ? s.originalText : "";
      if (!Number.isInteger(bulletIndex) || bulletIndex < 0 || bulletIndex >= bullets.length) continue;
      if (squash(originalText) !== squash(bullets[bulletIndex] || "")) continue;

      const keyword = typeof s.keyword === "string" && s.keyword.trim() ? s.keyword : key;
      const entryTexts = [...bullets, entry.title || "", entry.role || ""];
      const techStack = entry.techStack || "";
      if (!numbersGrounded(s.suggestedText, [...entryTexts, techStack])) continue;

      const entryKnown = knownTermsFromText([...entryTexts, techStack]);
      if (isLowercaseTool(keyword) && !isItemGrounded(keyword, entryKnown)) continue;
      if (ungroundedTerms(s.suggestedText, entryKnown).length > 0) continue;

      const allowed = hardSkillsIn([
        ...[...entryTexts, keyword].map((text) => ({ kind: "other" as const, text })),
        { kind: "skills", text: techStack },
      ]);
      const named = hardSkillsIn([{ kind: "other", text: s.suggestedText }]);
      if ([...named].some((skill) => !allowed.has(skill))) continue;

      result[key].push({
        section,
        index,
        editType: "rewrite",
        bulletIndex,
        originalText,
        suggestedText: s.suggestedText,
        keyword,
        reason: typeof s.reason === "string" ? s.reason : "",
      });
    }
  }
  return result;
}

async function handleRequestUnsafe(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  if (isRequestTooLarge(request, MAX_REQUEST_BYTES)) {
    return jsonResponse({ error: "Request body too large." }, 413);
  }

  const authResult = await authenticateClerkRequest(request);
  if (!authResult.ok) {
    return jsonResponse({ error: authResult.message }, authResult.status);
  }

  const rateLimit = await checkAIRateLimit(authResult.user.userId);
  if (!rateLimit.allowed) {
    return rateLimitedResponse(rateLimit.retryAfterSeconds);
  }

  const parsedBody = await readJsonObject(request, MAX_REQUEST_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.body;

  if (!body.resumeData || !Array.isArray(body.missingKeywords)) {
    return jsonResponse(
      { error: "resumeData and missingKeywords are required." },
      400,
    );
  }
  const resumeData = readResumeData<ResumeData>(body);
  const missingKeywords = stringArray(
    body,
    "missingKeywords",
    MAX_KEYWORD_ITEMS,
    MAX_KEYWORD_CHARS,
  );
  if (missingKeywords.length === 0) {
    return jsonResponse(
      { error: "resumeData and missingKeywords are required." },
      400,
    );
  }
  const jobDescription = optionalString(
    body,
    "jobDescription",
    MAX_JOB_DESCRIPTION_CHARS,
    {
      label: "jobDescription",
      tooLongMessage: `Job description is too long — please paste up to ${MAX_JOB_DESCRIPTION_CHARS.toLocaleString("en-US")} characters.`,
    },
  );

  try {
    let userContent = `Resume Data (JSON):\n${JSON.stringify(redactContactForAI(resumeData), null, 2)}\n\nMissing Keywords to Place:\n${missingKeywords.map((k) => `  - ${k}`).join("\n")}`;

    if (jobDescription) {
      userContent += `\n\nTarget Job Description:\n${jobDescription}`;
    }

    const rawResponse = await callServerAI(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      request.signal,
      // A list of suggested edits with their rationale.
      { maxTokens: 2500 },
    );

    const parsed = JSON.parse(extractJSON(rawResponse));

    if (!parsed.suggestions || typeof parsed.suggestions !== "object") {
      throw new Error("Response missing 'suggestions' object");
    }

    return jsonResponse({
      suggestions: validateKeywordSuggestions(
        parsed.suggestions,
        resumeData,
      ),
    });
  } catch (error) {
    return safeErrorResponse(
      error,
      "Couldn't suggest keyword placements right now. Please try again.",
      "keyword-placement",
    );
  }
}

async function handleRequest(request: Request): Promise<Response> {
  try {
    return await handleRequestUnsafe(request);
  } catch (error) {
    return safeErrorResponse(
      error,
      "Couldn't suggest keyword placements right now. Please try again.",
      "keyword-placement",
    );
  }
}

export default async function handler(
  requestOrNodeReq: Request | Record<string, unknown>,
  maybeNodeRes?: unknown,
): Promise<Response | void> {
  const request = toWebRequest(requestOrNodeReq);
  const response = await handleRequest(request);
  await flushServerErrors();

  if (isNodeResponse(maybeNodeRes)) {
    await sendNodeResponse(maybeNodeRes, response);
    return;
  }

  return response;
}
