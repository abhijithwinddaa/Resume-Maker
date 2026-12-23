import { memo, useState } from "react";
import { Check, Lightbulb, X } from "lucide-react";
import type { KeywordSuggestion } from "../utils/aiService";

/* ─── Suggestion Card ───────────────────────────────── */

const SuggestionCard = memo(function SuggestionCard({
  suggestion,
  onApply,
  onReject,
}: {
  suggestion: KeywordSuggestion;
  onApply: (s: KeywordSuggestion) => void;
  onReject: (s: KeywordSuggestion) => void;
}) {
  const sectionLabel = suggestion.section === "experience" ? "Experience" : "Projects";
  const editLabel = suggestion.editType === "rewrite" ? "Rewrite" : "New Bullet";

  return (
    <div className="keyword-gap-card">
      <div className="keyword-gap-card-header">
        <span className="keyword-gap-card-badge">{editLabel}</span>
        <span className="keyword-gap-card-section">{sectionLabel} #{suggestion.index + 1}</span>
      </div>
      {suggestion.editType === "rewrite" && suggestion.originalText && (
        <div className="keyword-gap-card-old">
          <span className="keyword-gap-card-label">Original:</span>
          <p>{suggestion.originalText}</p>
        </div>
      )}
      <div className="keyword-gap-card-new">
        <span className="keyword-gap-card-label">Suggested:</span>
        <p>{suggestion.suggestedText}</p>
      </div>
      <p className="keyword-gap-card-reason">{suggestion.reason}</p>
      <div className="keyword-gap-card-actions">
        <button
          className="keyword-gap-card-apply"
          onClick={() => onApply(suggestion)}
        >
          <Check size={14} /> Apply
        </button>
        <button
          className="keyword-gap-card-reject"
          onClick={() => onReject(suggestion)}
        >
          <X size={14} /> Dismiss
        </button>
      </div>
    </div>
  );
});

/* ─── Keyword Gap Drawer ────────────────────────────── */

export const KeywordGapDrawer = memo(function KeywordGapDrawer({
  keyword,
  suggestions,
  onClose,
  onApply,
  onDismiss,
}: {
  keyword: string | null;
  suggestions: KeywordSuggestion[];
  onClose: () => void;
  onApply: (s: KeywordSuggestion) => boolean;
  onDismiss: (s: KeywordSuggestion) => void;
}) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [staleNotice, setStaleNotice] = useState(false);

  const visibleSuggestions = suggestions.filter((s) => {
    const id = `${s.section}-${s.index}-${s.editType}-${s.bulletIndex ?? "new"}-${s.keyword}`;
    return !dismissedIds.has(id);
  });

  if (!keyword || suggestions.length === 0) return null;

  return (
    <div className="keyword-gap-drawer">
      <div className="keyword-gap-drawer-header">
        <div className="keyword-gap-drawer-title">
          <Lightbulb size={18} />
          <h4>Placing: {keyword}</h4>
        </div>
        <button
          className="keyword-gap-drawer-close"
          onClick={onClose}
          aria-label="Close suggestions"
        >
          <X size={18} />
        </button>
      </div>
      {staleNotice && (
        <p className="keyword-gap-empty" role="status">
          That bullet changed after this suggestion was made, so nothing was
          applied. Tap &ldquo;Look again&rdquo; for fresh suggestions.
        </p>
      )}
      {visibleSuggestions.length === 0 ? (
        <p className="keyword-gap-empty">
          All suggestions for <strong>{keyword}</strong> have been dismissed.
        </p>
      ) : (
        <div className="keyword-gap-cards">
          {visibleSuggestions.map((s) => {
            const id = `${s.section}-${s.index}-${s.editType}-${s.bulletIndex ?? "new"}-${s.keyword}`;
            return (
              <SuggestionCard
                key={id}
                suggestion={s}
                onApply={(su) => {
                  setDismissedIds((prev) => new Set(prev).add(id));
                  // Refused when the bullet was edited after the suggestion was made.
                  setStaleNotice(!onApply(su));
                }}
                onReject={() => {
                  setDismissedIds((prev) => new Set(prev).add(id));
                  onDismiss(s);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
});
