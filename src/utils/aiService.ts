import type { AISettings } from "../types/aiSettings";
import type { ResumeData } from "../types/resume";
import { getCacheKey, getCached, setCache } from "./aiCache";
import { loadPrivacySettings } from "../types/privacySettings";
import type {
  ParseResumeRequest,
  ParseResumeResponse,
} from "../types/serverAI";

export interface KeywordSuggestion {
  section: "experience" | "projects";
  index: number;
  editType: "rewrite" | "new";
  bulletIndex?: number;
  originalText?: string;
  suggestedText: string;
  keyword: string;
  reason: string;
}

let serverAuthTokenGetter: (() => Promise<string | null>) | null = null;

export function setServerAuthTokenGetter(
  getter: (() => Promise<string | null>) | null,
): void {
  serverAuthTokenGetter = getter;
}

export async function postServerAIRequest<TRequest, TResponse>(
  path: string,
  payload: TRequest,
  signal?: AbortSignal,
): Promise<TResponse> {
  if (!serverAuthTokenGetter) {
    throw new Error("Please sign in to continue.");
  }

  const token = await serverAuthTokenGetter();
  if (!token) {
    throw new Error("Please sign in to continue.");
  }

  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`.trim();
    if (!message) {
      message = `Request failed with status ${response.status}.`;
    }

    try {
      const bodyText = await response.text();

      if (bodyText.trim()) {
        try {
          const body = JSON.parse(bodyText) as {
            error?: string;
            message?: string;
          };

          if (body.error?.trim()) {
            message = body.error.trim();
          } else if (body.message?.trim()) {
            message = body.message.trim();
          } else if (response.status >= 500) {
            message = "Server error. Please try again in a moment.";
          }
        } catch {
          if (response.status >= 500) {
            message = "Server error. Please try again in a moment.";
          } else {
            message = bodyText.trim().slice(0, 240);
          }
        }
      } else if (response.status >= 500) {
        message = "Server error. Please try again in a moment.";
      }
    } catch {
      if (response.status >= 500) {
        message = "Server error. Please try again in a moment.";
      }
    }

    throw new Error(message);
  }

  return (await response.json()) as TResponse;
}

// ─── Keyword Gap Analysis ──────────────────────────────

export async function getKeywordPlacements(
  resumeData: ResumeData,
  missingKeywords: string[],
  jobDescription?: string,
  signal?: AbortSignal,
): Promise<Record<string, KeywordSuggestion[]>> {
  const response = await postServerAIRequest<
    { resumeData: ResumeData; missingKeywords: string[]; jobDescription?: string },
    { suggestions: Record<string, KeywordSuggestion[]> }
  >(
    "/api/optimize/keyword-placement",
    { resumeData, missingKeywords, jobDescription },
    signal,
  );
  return response.suggestions;
}

// ─── Resume Parser ───────────────────────────────────────

export async function parseResumeFromText(
  _settings: AISettings,
  resumeText: string,
  extractedLinks?: string[],
  signal?: AbortSignal,
): Promise<ResumeData> {
  // Check cache first
  const cacheKey = getCacheKey(
    "parse",
    resumeText,
    extractedLinks?.join(",") || "",
  );
  const cached = getCached<ResumeData>(cacheKey);
  if (cached) {
    console.warn("Parsed resume loaded from cache");
    return cached;
  }

  const cacheAllowed = loadPrivacySettings().cacheAIResponses;
  const response = await postServerAIRequest<
    ParseResumeRequest,
    ParseResumeResponse
  >(
    "/api/parse/resume",
    {
      resumeText,
      extractedLinks,
      cacheAllowed,
    },
    signal,
  );

  const parsed = response.resumeData;

  // A missing name is left for the user to fill in — the server already
  // rejects parses with no content at all.
  // Set defaults for optional fields
  if (!parsed.certificates) parsed.certificates = [];
  if (parsed.showCertificates === undefined) {
    parsed.showCertificates = parsed.certificates.length > 0;
  }
  if (!parsed.achievements) parsed.achievements = [];
  if (!parsed.education) parsed.education = [];
  if (!parsed.projects) parsed.projects = [];
  if (!parsed.skills) parsed.skills = [];
  if (!parsed.summary) parsed.summary = "";
  if (!parsed.experience) parsed.experience = [];
  if (parsed.showExperience === undefined) {
    parsed.showExperience = parsed.experience.length > 0;
  }
  if (!parsed.sectionOrder) {
    const { DEFAULT_SECTION_ORDER } = await import("../types/resume");
    parsed.sectionOrder = DEFAULT_SECTION_ORDER;
  }

  // Cache the result
  setCache(cacheKey, parsed);

  return parsed;
}
