import React, { Suspense, useMemo } from "react";
import {
  Trophy,
  AlertCircle,
  Clock,
  Zap,
  Edit3,
  Eye,
  EyeOff,
  FileType,
  Download,
  X,
  Loader2,
  ArrowLeft,
  Share2,
} from "lucide-react";
import { useAppStore } from "../store/appStore";
import { useShallow } from "zustand/react/shallow";
import { useScoreTarget } from "../hooks/useScoreTarget";
import { scoreResume } from "../scoring/scoreResume";
import { NO_SKILLS_NOTE, bandOf, cappedNote, comparedWith, hasSkills } from "../scoring/wording";
import { analyzeResumeFeedback } from "../utils/resumeFeedback";
import { formatCooldown } from "../utils/rateLimiter";
import ResumeTemplate from "./ResumeTemplate";
import { OptimizeReview } from "./OptimizeReview";
import type { ResumeChange } from "../utils/resumeDiff";
import ErrorBoundary from "./ErrorBoundary";
import { FeedbackSignalCard, FixList, ScoreBreakdown, ScoreMeter } from "./ScoreDetails";
import { PreviewSkeleton } from "./Skeleton";
import { SkillGaps } from "./SkillGaps";
import { TargetPicker } from "./TargetPicker";

interface ScoreScreenProps {
  handleOptimize: () => void;
  handleStopOptimize: () => void;
  handleEdit: () => void;
  handleExportDocx: () => void;
  handleExportPDF: () => void;
  isCompactScreen: boolean;
  useStickyMobileActions: boolean;
  isOptimizeCoolingDown: boolean;
  optimizeCooldownRemaining: number;
  showMobileResumePreview: boolean;
  setShowMobileResumePreview: (show: boolean) => void;
  isExporting: boolean;
  handleBack?: () => void;
  onPasteJobPost: () => void;
  /** AI changes waiting for the user's keep/discard decision. */
  reviewChanges?: ResumeChange[] | null;
  onApplyReview?: (accepted: Set<string>) => void;
  onDiscardReview?: () => void;
  /** One-line outcome of the last optimize run, e.g. nothing to change. */
  optimizeNotice?: string | null;
  /** Share a score improvement (from → to). */
  onShareImprovement?: (from: number, to: number) => void;
}

export const ScoreScreen: React.FC<ScoreScreenProps> = ({
  handleOptimize,
  handleStopOptimize,
  handleEdit,
  handleExportDocx,
  handleExportPDF,
  isCompactScreen,
  useStickyMobileActions,
  isOptimizeCoolingDown,
  optimizeCooldownRemaining,
  showMobileResumePreview,
  setShowMobileResumePreview,
  isExporting,
  handleBack,
  onPasteJobPost,
  reviewChanges,
  onApplyReview,
  onDiscardReview,
  optimizeNotice,
  onShareImprovement,
}) => {
  const { step, resumeData, optimizeDone, previousScore, isOptimizing, error } = useAppStore(
    useShallow((s) => ({
      step: s.step,
      resumeData: s.resumeData,
      optimizeDone: s.optimizeDone,
      previousScore: s.previousScore,
      isOptimizing: s.isOptimizing,
      error: s.error,
    })),
  );
  const { post, roleLabel } = useScoreTarget();
  // Worked out from the resume on screen, so it can never be out of date.
  const check = useMemo(() => (resumeData ? scoreResume(resumeData, post) : null), [resumeData, post]);
  const signals = useMemo(() => (resumeData ? analyzeResumeFeedback(resumeData).signals : []), [resumeData]);

  if (step !== "score" || !check || !resumeData) return null;

  const { total } = check;
  const improved = optimizeDone && previousScore !== null && total > previousScore;

  return (
    <div
      className="score-step"
      role="region"
      aria-label="Your score"
    >
      <div className="score-left">
        <div className="score-header" data-tour="score-meter">
          <ScoreMeter score={total} />
          <div className="score-verdict">
            <h3>{post ? bandOf(total).label : "How your resume is written"}</h3>
            <TargetPicker onPasteJobPost={onPasteJobPost} />
            <p>
              {post ? comparedWith(roleLabel) : "Pick a job to check your skills too. Your score will change."}
            </p>
            {improved && (
              <div className="improvement-badge">
                <Trophy size={16} />
                Improved: {previousScore} &rarr; {total}
                {onShareImprovement && (
                  <button
                    type="button"
                    className="improvement-share"
                    onClick={() => onShareImprovement(previousScore, total)}
                  >
                    <Share2 size={13} aria-hidden="true" /> Share
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {post && !hasSkills(check) && <p className="score-warning">{NO_SKILLS_NOTE}</p>}
        {check.capped && <p className="score-warning">{cappedNote(total)}</p>}

        <FixList fixes={check.fixes} />
        {hasSkills(check) && <SkillGaps check={check} jobPost={post} />}
        <ScoreBreakdown parts={check.parts} />

        <div className="feedback-section">
          <h4>More about your writing</h4>
          <div className="feedback-grid">
            {signals.map((signal) => (
              <FeedbackSignalCard key={signal.id} signal={signal} />
            ))}
          </div>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {isOptimizing && (
          <div className="optimize-progress">
            <div className="optimize-header" role="status">
              <span>
                <Loader2 size={14} className="spin" aria-hidden="true" /> AI is rewriting your lines. You choose what to keep.
              </span>
            </div>
            <button
              className="btn-secondary"
              onClick={handleStopOptimize}
            >
              Stop
            </button>
          </div>
        )}

        {!isOptimizing && reviewChanges && reviewChanges.length > 0 && onApplyReview && onDiscardReview && (
          <OptimizeReview
            changes={reviewChanges}
            onApply={onApplyReview}
            onDiscard={onDiscardReview}
          />
        )}

        {!isOptimizing && !reviewChanges && optimizeNotice && (
          <p className="optimize-notice" role="status">
            {optimizeNotice}
          </p>
        )}

        {!isOptimizing && !reviewChanges && (
          <div
            className={`score-actions ${useStickyMobileActions ? "score-actions-sticky" : ""}`}
          >
            {handleBack && (
              <button className="btn-secondary" onClick={handleBack}>
                <ArrowLeft size={18} /> Back
              </button>
            )}
            <button
              className="btn-optimize"
              data-tour="optimize"
              onClick={handleOptimize}
              disabled={isOptimizeCoolingDown}
            >
              {isOptimizeCoolingDown ? (
                <>
                  <Clock size={18} />
                  Wait {formatCooldown(optimizeCooldownRemaining)}
                </>
              ) : (
                <>
                  <Zap size={18} />
                  {optimizeDone ? "Improve again" : "Improve with AI"}
                </>
              )}
            </button>
            <button
              className="btn-edit"
              onClick={handleEdit}
              data-tour="go-editor"
            >
              <Edit3 size={18} />
              {optimizeDone ? "Edit Resume" : "Edit Manually"}
            </button>
          </div>
        )}

        {isCompactScreen && (
          <div className="mobile-resume-trigger-row">
            <button
              className={`btn-secondary mobile-resume-trigger ${showMobileResumePreview ? "mobile-eye-btn-active" : ""}`}
              onClick={() => setShowMobileResumePreview(!showMobileResumePreview)}
              aria-expanded={showMobileResumePreview}
            >
              {showMobileResumePreview ? <EyeOff size={16} /> : <Eye size={16} />}
              {showMobileResumePreview ? "Hide Resume" : "Show Resume"}
            </button>
            <div className="mobile-export-row">
              <button
                className="btn-secondary mobile-export-btn"
                onClick={handleExportDocx}
                disabled={isExporting}
              >
                <FileType size={14} /> DOCX
              </button>
              <button
                className="btn-primary-mobile mobile-export-btn"
                onClick={handleExportPDF}
                disabled={isExporting}
              >
                <Download size={14} /> Export PDF
              </button>
            </div>
          </div>
        )}
      </div>

      {!isCompactScreen && (
        <div className="score-right">
          <div className="preview-container">
            <ErrorBoundary>
              <Suspense fallback={<PreviewSkeleton />}>
                <ResumeTemplate data={resumeData} />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      )}

      {/* Mobile Preview Toggle Overlay */}
      {isCompactScreen && showMobileResumePreview && (
        <div
          className="mobile-resume-overlay"
          onClick={() => setShowMobileResumePreview(false)}
        >
          <div
            className="mobile-resume-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mobile-resume-sheet-header">
              <h3>Resume Preview</h3>
              <button
                className="mobile-resume-close"
                onClick={() => setShowMobileResumePreview(false)}
                aria-label="Close preview"
              >
                <X size={20} />
              </button>
            </div>
            <div className="mobile-resume-sheet-body">
              <div className="preview-container">
                <ErrorBoundary>
                  <Suspense fallback={<PreviewSkeleton />}>
                    <ResumeTemplate data={resumeData} />
                  </Suspense>
                </ErrorBoundary>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default ScoreScreen;
