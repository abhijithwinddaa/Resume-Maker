import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Activity, X } from "lucide-react";
import type { ResumeData } from "../types/resume";
import { scoreResume } from "../scoring/scoreResume";
import { NO_SKILLS_NOTE, bandOf, hasSkills } from "../scoring/wording";
import { useScoreTarget } from "../hooks/useScoreTarget";
import { TargetPicker } from "./TargetPicker";
import "./LiveScoreBadge.css";

interface LiveScoreBadgeProps {
  resume: ResumeData;
  /** Opens the score screen: the same number, with everything behind it. */
  onOpenScore: () => void;
  onPasteJobPost: () => void;
}

const TWEEN_MS = 450;
const DELTA_VISIBLE_MS = 1600;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

const TONES = { high: "good", middle: "fair", low: "low" } as const;

/** Counts from the previous value to the new one so changes are noticeable. */
function useTweenedNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = target;
    if (from === target) return;

    if (prefersReducedMotion()) {
      const frame = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(frame);
    }

    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(from + (target - from) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}

export function LiveScoreBadge({ resume, onOpenScore, onPasteJobPost }: LiveScoreBadgeProps) {
  const { post, roleLabel } = useScoreTarget();
  // Typing stays instant; the check catches up a moment later.
  const deferredResume = useDeferredValue(resume);
  const check = useMemo(() => scoreResume(deferredResume, post), [deferredResume, post]);
  const { total, fixes, skills } = check;
  const shown = useTweenedNumber(total);

  const [delta, setDelta] = useState<number | null>(null);
  const previousRef = useRef({ total, post });
  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { total, post };
    const change = total - previous.total;
    if (change === 0) return;
    // Another job is a different question, not a better or worse resume.
    const show = requestAnimationFrame(() => setDelta(post === previous.post ? change : null));
    const hide = window.setTimeout(() => setDelta(null), DELTA_VISIBLE_MS);
    return () => {
      cancelAnimationFrame(show);
      window.clearTimeout(hide);
    };
  }, [total, post]);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const level = TONES[bandOf(total).id];
  const asked = Object.values(skills).flat().length;

  return (
    <div className="live-score" ref={rootRef}>
      <button
        type="button"
        className={`live-score-badge live-score-${level}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Live check: ${total} out of 100. Show what to improve.`}
        title="Updates as you type. No AI."
        data-tour="live-score"
      >
        <Activity size={14} aria-hidden="true" />
        <span className="live-score-label">Live check</span>
        <span className="live-score-value">{shown}</span>
        {delta !== null && (
          <span
            key={total}
            className={`live-score-delta ${delta > 0 ? "is-up" : "is-down"}`}
            aria-hidden="true"
          >
            {delta > 0 ? `+${delta}` : delta}
          </span>
        )}
      </button>
      {/* Screen readers hear the settled number, not every tween frame. */}
      <span className="sr-only" aria-live="polite">
        Live check {total}
      </span>

      {open && (
        <div className="live-score-popover" role="dialog" aria-label="Live check details">
          <div className="live-score-popover-head">
            <strong>Live check · {total}/100</strong>
            <button
              type="button"
              className="live-score-close"
              onClick={() => setOpen(false)}
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
          <TargetPicker
            onPasteJobPost={() => {
              setOpen(false);
              onPasteJobPost();
            }}
          />
          <p className="live-score-explain">
            {!post
              ? "This only covers how your resume is written. Pick a job to check your skills too."
              : hasSkills(check)
                ? `You show ${skills.shown.length} of the ${asked} skills ${roleLabel ? "this role usually asks for" : "this job post asks for"} in your work.`
                : NO_SKILLS_NOTE}
          </p>
          {fixes.length > 0 ? (
            <>
              <p className="live-score-subhead">Fix these first</p>
              <ul className="live-score-issues">
                {fixes.map((fix) => (
                  <li key={fix.kind}>
                    {fix.title}
                    {fix.names && <strong> {fix.names.join(", ")}</strong>}
                    {fix.quote && <q>{fix.quote}</q>}
                    {fix.points > 0 && <span className="live-score-points">+{fix.points}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="live-score-allgood">Nothing big left to fix.</p>
          )}
          <button
            type="button"
            className="live-score-full"
            onClick={() => {
              setOpen(false);
              onOpenScore();
            }}
          >
            See the full check
          </button>
        </div>
      )}
    </div>
  );
}

export default LiveScoreBadge;
