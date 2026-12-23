import { memo } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { Fix } from "../scoring/instantCheck";
import type { ScorePart } from "../scoring/score";
import { PART_LABELS, bandOf, toShares } from "../scoring/wording";
import type { ResumeFeedbackSignal } from "../utils/resumeFeedback";
import "./ScoreDetails.css";

/* The pieces of the score screen that only show what the check found. */

const BAND_COLORS = { high: "#22c55e", middle: "#f59e0b", low: "#ef4444" } as const;

export const ScoreMeter = memo(function ScoreMeter({
  score,
  size = 160,
}: {
  score: number;
  size?: number;
}) {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = BAND_COLORS[bandOf(score).id];

  return (
    <div className="score-meter">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="10"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
      </svg>
      <div className="score-meter-text">
        <span className="score-number" style={{ color }}>
          {score}
        </span>
        <span className="score-label">/ 100</span>
      </div>
    </div>
  );
});

const BreakdownBar = memo(function BreakdownBar({
  label,
  score,
  weight,
}: {
  label: string;
  score: number;
  weight: number;
}) {
  const color = BAND_COLORS[bandOf(score).id];
  return (
    <div className="breakdown-bar">
      <div className="breakdown-info">
        <span className="breakdown-label">{label}</span>
        <span className="breakdown-score">
          {score}/100 <small>({weight}%)</small>
        </span>
      </div>
      <div className="breakdown-track">
        <div
          className="breakdown-fill"
          style={{ width: `${score}%`, background: color }}
        />
      </div>
    </div>
  );
});

export const FeedbackSignalCard = memo(function FeedbackSignalCard({
  signal,
}: {
  signal: ResumeFeedbackSignal;
}) {
  const Icon =
    signal.status === "good"
      ? CheckCircle2
      : signal.status === "warning"
        ? AlertTriangle
        : AlertCircle;

  const statusLabel =
    signal.status === "good"
      ? "Strong"
      : signal.status === "warning"
        ? "Needs work"
        : "High priority";

  return (
    <article className={`feedback-card feedback-card-${signal.status}`}>
      <div className="feedback-card-header">
        <div className="feedback-card-title">
          <Icon size={16} />
          <h5>{signal.title}</h5>
        </div>
        <span className={`feedback-badge feedback-badge-${signal.status}`}>
          {statusLabel}
        </span>
      </div>
      <p>{signal.summary}</p>
      {signal.details.length > 0 && (
        <ul>
          {signal.details.map((detail) => (
            <li key={`${signal.id}-${detail}`}>{detail}</li>
          ))}
        </ul>
      )}
    </article>
  );
});

export function ScoreBreakdown({ parts }: { parts: ScorePart[] }) {
  const shares = toShares(parts.map((part) => part.weight));
  return (
    <div className="breakdown-section">
      <h4>Where the score comes from</h4>
      {parts.map((part, i) => (
        <BreakdownBar key={part.id} label={PART_LABELS[part.id]} score={part.score} weight={shares[i]} />
      ))}
    </div>
  );
}

export function FixList({ fixes }: { fixes: Fix[] }) {
  return (
    <div className="fixes-section">
      <h4>Fix these first</h4>
      {fixes.length === 0 ? (
        <p>Nothing big to fix for this job.</p>
      ) : (
        <ol className="fix-list">
          {fixes.map((fix) => (
            <li key={fix.kind} className="fix-card">
              <div className="fix-card-head">
                <h5>{fix.title}</h5>
                {fix.points > 0 && <span className="fix-points">up to +{fix.points}</span>}
              </div>
              {fix.names && (
                <div className="keyword-tags">
                  {fix.names.map((name) => (
                    <span key={name} className="tag">
                      {name}
                    </span>
                  ))}
                </div>
              )}
              {fix.quote && <blockquote>{fix.quote}</blockquote>}
              <p>{fix.detail}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
