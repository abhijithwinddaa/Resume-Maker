import type { ResumeData } from "./resume";
import type { DetectedStyle } from "../utils/templateDetector";

export interface RewriteResumeRequest {
  resumeData: ResumeData;
  jobDescription?: string;
  iteration: number;
  mode: "jd" | "self";
  cacheAllowed: boolean;
}

export interface RewriteResumeResponse {
  resumeData: ResumeData;
  cached: boolean;
}

export interface ParseResumeRequest {
  resumeText: string;
  extractedLinks?: string[];
  cacheAllowed: boolean;
}

export interface ParseResumeResponse {
  resumeData: ResumeData;
  cached: boolean;
}

export interface DetectTemplateRequest {
  resumeText: string;
  cacheAllowed: boolean;
}

export interface DetectTemplateResponse {
  detectedStyle: DetectedStyle;
  cached: boolean;
}

export interface GenerateCoverLetterRequest {
  resumeText: string;
  jobDescription: string;
  companyName: string;
  position: string;
  cacheAllowed: boolean;
}

export interface GenerateCoverLetterResponse {
  content: string;
  cached: boolean;
}
