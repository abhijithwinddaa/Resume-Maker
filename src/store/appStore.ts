import { create } from "zustand";
import { findRole } from "../scoring/roles";
import type { ResumeData } from "../types/resume";
import type { KeywordSuggestion } from "../utils/aiService";
import type { TemplateId, TemplateCustomization } from "../types/templates";
import { DEFAULT_CUSTOMIZATION } from "../types/templates";
import type { AISettings } from "../types/aiSettings";
import { loadAISettings, saveAISettings } from "../types/aiSettings";
import type { PrivacySettings } from "../types/privacySettings";
import {
  loadPrivacySettings,
  savePrivacySettings,
} from "../types/privacySettings";
import type { DetectedStyle } from "../utils/templateDetector";

// localStorage can throw (Safari private mode, quota full, blocked site data).
// A preference that fails to persist must never abort the state update.
export function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// ─── Undo/Redo History ───────────────────────────────
const MAX_HISTORY = 50;

interface HistoryState {
  past: ResumeData[];
  future: ResumeData[];
}

// ─── Cover Letter ────────────────────────────────────
export interface CoverLetterData {
  content: string;
  companyName: string;
  position: string;
}

// ─── Multi-resume ────────────────────────────────────
export interface SavedResumeSummary {
  id: string;
  name: string;
  updatedAt: number;
  templateId: TemplateId;
}

export type AppStep = "landing" | "input" | "analyzing" | "score" | "editor";
export type AppMode = "ats" | "edit" | "create" | null;
export type ThemeMode = "light" | "dark" | "system";
export type ExportPageMode =
  | "auto"
  | "auto-adaptive"
  | "force-single-page"
  | "allow-multi-page";

interface AppState {
  // ─── Core State ─────────────────────────
  step: AppStep;
  mode: AppMode;
  resumeText: string;
  jdText: string;
  /** The role picked from the list. It wins over jdText; null means use jdText. */
  targetRole: string | null;
  resumeData: ResumeData | null;
  isOptimizing: boolean;
  previousScore: number | null;
  loadingMessage: string;
  error: string | null;
  optimizeDone: boolean;
  uploadedFileName: string | null;
  isPdfLoading: boolean;
  isSaving: boolean;
  isDbLoading: boolean;
  cooldownRemaining: number;
  hasBackup: boolean;
  /** Bumped whenever a DIFFERENT resume is loaded (or cleared). */
  loadEpoch: number;

  // ─── Template ───────────────────────────
  templateId: TemplateId;
  customization: TemplateCustomization;

  // ─── Detected Style (from uploaded PDF) ─
  detectedStyle: DetectedStyle | null;
  originalPdfUrl: string | null;
  showOriginalPdf: boolean;

  // ─── Theme ──────────────────────────────
  theme: ThemeMode;

  // ─── Export Behavior ─────────────────────
  exportPageMode: ExportPageMode;

  // ─── AI Settings ────────────────────────
  aiSettings: AISettings;

  // ─── Multi-resume ──────────────────────
  resumes: SavedResumeSummary[];
  activeResumeId: string | null;
  activeResumeName: string | null;

  // ─── Cover Letter ─────────────────────
  coverLetter: CoverLetterData | null;
  isGeneratingCoverLetter: boolean;
  privacySettings: PrivacySettings;

  // ─── Keyword Gap Analysis ─────────────
  keywordSuggestions: Record<string, KeywordSuggestion[]> | null;
  isAnalyzingKeywords: boolean;
  activeKeyword: string | null;

  // ─── Active Section for Editor ──────────
  activeSection: string | null;

  // ─── Undo/Redo ────────────────────────
  history: HistoryState;

  // ─── Actions ──────────────────────────────
  setStep: (step: AppStep) => void;
  setMode: (mode: AppMode) => void;
  setResumeText: (text: string) => void;
  setJdText: (text: string) => void;
  setTargetRole: (roleId: string | null) => void;
  setResumeData: (data: ResumeData | null, recordHistory?: boolean) => void;
  /** Load a different resume: sets the data AND resets undo history. */
  loadResume: (data: ResumeData | null) => void;
  setIsOptimizing: (v: boolean) => void;
  setPreviousScore: (s: number | null) => void;
  setLoadingMessage: (msg: string) => void;
  setError: (err: string | null) => void;
  setOptimizeDone: (v: boolean) => void;
  setUploadedFileName: (name: string | null) => void;
  setIsPdfLoading: (v: boolean) => void;
  setIsSaving: (v: boolean) => void;
  setIsDbLoading: (v: boolean) => void;
  setCooldownRemaining: (v: number) => void;
  setHasBackup: (v: boolean) => void;

  // Template actions
  setTemplateId: (id: TemplateId) => void;
  setCustomization: (c: Partial<TemplateCustomization>) => void;

  // Detected style actions
  setDetectedStyle: (style: DetectedStyle | null) => void;
  applyDetectedStyle: () => void;
  setOriginalPdfUrl: (url: string | null) => void;
  setShowOriginalPdf: (v: boolean) => void;

  // Theme actions
  setTheme: (theme: ThemeMode) => void;

  // Export behavior actions
  setExportPageMode: (mode: ExportPageMode) => void;

  // AI Settings actions
  setAISettings: (settings: Partial<AISettings>) => void;

  // Multi-resume actions
  setResumes: (resumes: SavedResumeSummary[]) => void;
  setActiveResumeId: (id: string | null) => void;
  setActiveResumeName: (name: string | null) => void;

  // Cover letter actions
  setCoverLetter: (cl: CoverLetterData | null) => void;
  setIsGeneratingCoverLetter: (v: boolean) => void;
  setPrivacySettings: (settings: Partial<PrivacySettings>) => void;

  // Keyword gap analysis actions
  setKeywordSuggestions: (suggestions: Record<string, KeywordSuggestion[]> | null) => void;
  setIsAnalyzingKeywords: (v: boolean) => void;
  setActiveKeyword: (keyword: string | null) => void;
  /** Returns false (and changes nothing) when the target bullet changed. */
  applyKeywordSuggestion: (suggestion: KeywordSuggestion) => boolean;

  // Active section actions
  setActiveSection: (section: string | null) => void;

  // Undo/Redo actions
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Composite actions
  startOver: () => void;
  newJD: () => void;
}

function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("theme-mode");
    if (saved === "dark" || saved === "light" || saved === "system")
      return saved;
  } catch {
    /* ignore */
  }
  // Light unless the user picked otherwise (dark is one click away).
  return "light";
}

function loadTemplateId(): TemplateId {
  try {
    const saved = localStorage.getItem("template-id");
    if (saved) return saved as TemplateId;
  } catch {
    /* ignore */
  }
  return "classic";
}

function loadCustomization(): TemplateCustomization {
  try {
    const saved = localStorage.getItem("template-customization");
    if (saved) return { ...DEFAULT_CUSTOMIZATION, ...JSON.parse(saved) };
  } catch {
    /* ignore */
  }
  return DEFAULT_CUSTOMIZATION;
}

function loadTargetRole(): string | null {
  try {
    return findRole(localStorage.getItem("target-role"))?.id ?? null;
  } catch {
    return null;
  }
}

function loadExportPageMode(): ExportPageMode {
  try {
    const saved = localStorage.getItem("export-page-mode");
    if (
      saved === "auto" ||
      saved === "auto-adaptive" ||
      saved === "force-single-page" ||
      saved === "allow-multi-page"
    ) {
      return saved;
    }
  } catch {
    /* ignore */
  }
  return "auto";
}

export const useAppStore = create<AppState>((set, get) => ({
  // ─── Initial State ──────────────────
  step: "landing",
  mode: null,
  resumeText: "",
  jdText: "",
  targetRole: loadTargetRole(),
  resumeData: null,
  isOptimizing: false,
  previousScore: null,
  loadingMessage: "",
  error: null,
  optimizeDone: false,
  uploadedFileName: null,
  isPdfLoading: false,
  isSaving: false,
  isDbLoading: false,
  cooldownRemaining: 0,
  hasBackup: false,
  loadEpoch: 0,

  templateId: loadTemplateId(),
  customization: loadCustomization(),
  detectedStyle: null,
  originalPdfUrl: null,
  showOriginalPdf: false,
  theme: loadTheme(),
  exportPageMode: loadExportPageMode(),
  aiSettings: loadAISettings(),
  resumes: [],
  activeResumeId: null,
  activeResumeName: null,
  coverLetter: null,
  isGeneratingCoverLetter: false,
  privacySettings: loadPrivacySettings(),
  keywordSuggestions: null,
  isAnalyzingKeywords: false,
  activeKeyword: null,
  activeSection: "contact",
  history: { past: [], future: [] },

  // ─── Simple Setters ─────────────────
  setStep: (step) => set({ step }),
  setMode: (mode) => set({ mode }),
  setResumeText: (resumeText) => set({ resumeText }),
  setJdText: (jdText) => set({ jdText }),
  setTargetRole: (targetRole) => {
    safeSet("target-role", targetRole ?? "");
    // Gains and suggestions that were for another job no longer mean anything.
    set({
      targetRole,
      previousScore: null,
      optimizeDone: false,
      keywordSuggestions: null,
      activeKeyword: null,
    });
  },
  setResumeData: (data, recordHistory = true) => {
    const state = get();
    if (recordHistory && state.resumeData && data) {
      const past = [...state.history.past, state.resumeData].slice(
        -MAX_HISTORY,
      );
      set({ resumeData: data, history: { past, future: [] } });
    } else {
      set({ resumeData: data });
    }
  },
  loadResume: (data) =>
    set((state) => ({
      resumeData: data,
      history: { past: [], future: [] },
      loadEpoch: state.loadEpoch + 1,
    })),
  setIsOptimizing: (isOptimizing) => set({ isOptimizing }),
  setPreviousScore: (previousScore) => set({ previousScore }),
  setLoadingMessage: (loadingMessage) => set({ loadingMessage }),
  setError: (error) => set({ error }),
  setOptimizeDone: (optimizeDone) => set({ optimizeDone }),
  setUploadedFileName: (uploadedFileName) => set({ uploadedFileName }),
  setIsPdfLoading: (isPdfLoading) => set({ isPdfLoading }),
  setIsSaving: (isSaving) => set({ isSaving }),
  setIsDbLoading: (isDbLoading) => set({ isDbLoading }),
  setCooldownRemaining: (cooldownRemaining) => set({ cooldownRemaining }),
  setHasBackup: (hasBackup) => set({ hasBackup }),

  // Template
  setTemplateId: (templateId) => {
    safeSet("template-id", templateId);
    set({ templateId });
  },
  setCustomization: (partial) => {
    const merged = { ...get().customization, ...partial };
    safeSet("template-customization", JSON.stringify(merged));
    set({ customization: merged });
  },

  // Detected style
  setDetectedStyle: (detectedStyle) => set({ detectedStyle }),
  applyDetectedStyle: () => {
    const { detectedStyle } = get();
    if (!detectedStyle) return;
    const { templateId, customization } = detectedStyle;
    safeSet("template-id", templateId);
    safeSet("template-customization", JSON.stringify(customization));
    set({ templateId, customization });
  },
  setOriginalPdfUrl: (originalPdfUrl) => {
    // Revoke previous blob URL to prevent memory leaks
    const prev = get().originalPdfUrl;
    if (prev) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        /* ignore */
      }
    }
    set({ originalPdfUrl });
  },
  setShowOriginalPdf: (showOriginalPdf) => set({ showOriginalPdf }),

  // Theme
  setTheme: (theme) => {
    safeSet("theme-mode", theme);
    set({ theme });
  },

  // Export behavior
  setExportPageMode: (exportPageMode) => {
    safeSet("export-page-mode", exportPageMode);
    set({ exportPageMode });
  },

  // AI Settings
  setAISettings: (partial) => {
    const merged = { ...get().aiSettings, ...partial };
    saveAISettings(merged);
    set({ aiSettings: merged });
  },

  // Multi-resume
  setResumes: (resumes) => set({ resumes }),
  setActiveResumeId: (activeResumeId) => set({ activeResumeId }),
  setActiveResumeName: (activeResumeName) => set({ activeResumeName }),

  // Cover letter
  setCoverLetter: (coverLetter) => set({ coverLetter }),
  setIsGeneratingCoverLetter: (isGeneratingCoverLetter) =>
    set({ isGeneratingCoverLetter }),

  // Privacy
  setPrivacySettings: (partial) => {
    const merged = { ...get().privacySettings, ...partial };
    savePrivacySettings(merged);
    set({ privacySettings: merged });
  },

  // Keyword gap analysis
  setKeywordSuggestions: (keywordSuggestions) => set({ keywordSuggestions }),
  setIsAnalyzingKeywords: (isAnalyzingKeywords) => set({ isAnalyzingKeywords }),
  setActiveKeyword: (activeKeyword) => set({ activeKeyword }),
  applyKeywordSuggestion: (suggestion) => {
    const { resumeData } = get();
    if (!resumeData) return false;
    const updated = structuredClone(resumeData);
    const entry =
      suggestion.section === "experience"
        ? updated.experience?.[suggestion.index]
        : suggestion.section === "projects"
          ? updated.projects?.[suggestion.index]
          : undefined;
    if (!entry) return false;
    const bullets = Array.isArray(entry.bullets) ? entry.bullets : [];

    if (suggestion.editType === "rewrite") {
      let target = -1;
      const original = suggestion.originalText;
      if (typeof original === "string") {
        // Only touch a bullet that still says what the suggestion was based on.
        if (
          typeof suggestion.bulletIndex === "number" &&
          bullets[suggestion.bulletIndex] === original
        ) {
          target = suggestion.bulletIndex;
        } else {
          target = bullets.indexOf(original);
        }
      } else if (
        typeof suggestion.bulletIndex === "number" &&
        typeof bullets[suggestion.bulletIndex] === "string"
      ) {
        target = suggestion.bulletIndex; // no original recorded: legacy behaviour
      }
      if (target < 0) return false;
      bullets[target] = suggestion.suggestedText;
    } else if (suggestion.editType === "new") {
      bullets.push(suggestion.suggestedText);
    } else {
      return false;
    }
    entry.bullets = bullets;
    get().setResumeData(updated, true);
    return true;
  },

  // Active Section
  setActiveSection: (activeSection) => set({ activeSection }),

  // Undo/Redo
  undo: () => {
    const { history, resumeData } = get();
    if (history.past.length === 0) return;
    const prev = history.past[history.past.length - 1];
    const newPast = history.past.slice(0, -1);
    const newFuture = resumeData
      ? [resumeData, ...history.future].slice(0, MAX_HISTORY)
      : history.future;
    set({ resumeData: prev, history: { past: newPast, future: newFuture } });
  },
  redo: () => {
    const { history, resumeData } = get();
    if (history.future.length === 0) return;
    const next = history.future[0];
    const newFuture = history.future.slice(1);
    const newPast = resumeData
      ? [...history.past, resumeData].slice(-MAX_HISTORY)
      : history.past;
    set({ resumeData: next, history: { past: newPast, future: newFuture } });
  },
  canUndo: () => get().history.past.length > 0,
  canRedo: () => get().history.future.length > 0,

  // Composite
  startOver: () => {
    // Revoke blob URL before clearing to prevent memory leak
    const prev = get().originalPdfUrl;
    if (prev) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        /* ignore */
      }
    }
    set({
      step: "landing",
      mode: null,
      resumeData: null,
      error: null,
      previousScore: null,
      optimizeDone: false,
      isOptimizing: false,
      uploadedFileName: null,
      jdText: "",
      resumeText: "",
      activeResumeId: null,
      activeResumeName: null,
      coverLetter: null,
      activeSection: "contact",
      history: { past: [], future: [] },
      loadEpoch: get().loadEpoch + 1,
      keywordSuggestions: null,
      isAnalyzingKeywords: false,
      activeKeyword: null,
      detectedStyle: null,
      originalPdfUrl: null,
      showOriginalPdf: false,
    });
  },
  newJD: () =>
    set({
      jdText: "",
      error: null,
      previousScore: null,
      optimizeDone: false,
      isOptimizing: false,
      step: "input",
      mode: "ats",
      coverLetter: null,
      keywordSuggestions: null,
      activeKeyword: null,
    }),
}));
