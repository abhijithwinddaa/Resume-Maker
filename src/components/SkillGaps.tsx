import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { optionsOf, type InstantCheck } from "../scoring/instantCheck";
import type { RequirementResult } from "../scoring/score";
import { SKILL_GROUPS } from "../scoring/wording";
import { useAppStore } from "../store/appStore";
import { getKeywordPlacements, type KeywordSuggestion } from "../utils/aiService";
import { KeywordGapDrawer } from "./KeywordGapDrawer";

/** Skills shown per group before "Show more": a wall of 20 reads as "add all of these". */
const VISIBLE_LIMIT = 10;

const TAG_CLASS = {
  shown: "tag-match",
  listed: "tag-listed",
  misspelled: "tag-misspelled",
  missing: "tag-missing",
} as const;

interface SkillGapsProps {
  check: InstantCheck;
  jobPost: string;
}

/** The job's skills, by how well the resume backs them up, and where the rest could go. */
export function SkillGaps({ check, jobPost }: SkillGapsProps) {
  const {
    resumeData,
    keywordSuggestions,
    isAnalyzingKeywords,
    activeKeyword,
    setKeywordSuggestions,
    setIsAnalyzingKeywords,
    setActiveKeyword,
    applyKeywordSuggestion,
  } = useAppStore(
    useShallow((s) => ({
      resumeData: s.resumeData,
      keywordSuggestions: s.keywordSuggestions,
      isAnalyzingKeywords: s.isAnalyzingKeywords,
      activeKeyword: s.activeKeyword,
      setKeywordSuggestions: s.setKeywordSuggestions,
      setIsAnalyzingKeywords: s.setIsAnalyzingKeywords,
      setActiveKeyword: s.setActiveKeyword,
      applyKeywordSuggestion: s.applyKeywordSuggestion,
    })),
  );
  const [showAll, setShowAll] = useState(false);
  const [failed, setFailed] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  // Not the listed ones: only the person knows which project they used those in.
  const { missing } = check.skills;
  const terms = useMemo(() => [...new Set(missing.flatMap(optionsOf))], [missing]);

  const suggestionsFor = useCallback(
    (skill: RequirementResult): KeywordSuggestion[] =>
      optionsOf(skill).flatMap((option) => keywordSuggestions?.[option] ?? []),
    [keywordSuggestions],
  );
  const active = missing.find((skill) => skill.name === activeKeyword);
  const foundAny = missing.some((skill) => suggestionsFor(skill).length > 0);

  const findPlaces = async () => {
    if (!resumeData || terms.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsAnalyzingKeywords(true);
    setKeywordSuggestions(null);
    setFailed(false);
    try {
      setKeywordSuggestions(
        await getKeywordPlacements(resumeData, terms, jobPost || undefined, controller.signal),
      );
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      setIsAnalyzingKeywords(false);
    }
  };

  return (
    <div className="keywords-section">
      <div className="keyword-gap-header">
        <h4>Skills for this job</h4>
        {terms.length > 0 && (
          <button className="keyword-analyze-btn" onClick={findPlaces} disabled={isAnalyzingKeywords}>
            {isAnalyzingKeywords ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
            {isAnalyzingKeywords ? "Looking…" : keywordSuggestions ? "Look again" : "Find where they fit"}
          </button>
        )}
      </div>
      <div role="status">
        {failed && <p className="keyword-honesty-note">That didn't work. Please try again in a minute.</p>}
        {keywordSuggestions && (
          <p className="keyword-honesty-note">
            {foundAny
              ? "Tap a skill with an arrow to see where it could go."
              : "No line in your resume clearly shows the others yet. If you've used one, write a line about it yourself."}
          </p>
        )}
      </div>

      {SKILL_GROUPS.map(({ id, title, note, label }) => {
        const skills = check.skills[id];
        if (skills.length === 0) return null;
        const visible = id === "missing" && !showAll ? skills.slice(0, VISIBLE_LIMIT) : skills;
        return (
          <div key={id} className="skill-group" data-tour={id === "missing" ? "missing-keywords" : undefined}>
            <h5>
              {title} ({skills.length})
            </h5>
            <p>{note}</p>
            <div className="keyword-tags">
              {visible.map((skill) => {
                const content = (
                  <>
                    {label(skill)}
                    {skill.priority === "nice" && <small> optional</small>}
                  </>
                );
                const isOpen = skill.name === activeKeyword;
                return id === "missing" && suggestionsFor(skill).length > 0 ? (
                  <button
                    key={skill.name}
                    className={`tag ${TAG_CLASS[id]} tag-missing-interactive ${isOpen ? "tag-missing-active" : ""}`}
                    onClick={() => setActiveKeyword(isOpen ? null : skill.name)}
                    aria-expanded={isOpen}
                  >
                    {content}
                    <ChevronDown size={12} className={`keyword-chevron ${isOpen ? "keyword-chevron-open" : ""}`} />
                  </button>
                ) : (
                  <span key={skill.name} className={`tag ${TAG_CLASS[id]}`}>
                    {content}
                  </span>
                );
              })}
              {id === "missing" && skills.length > VISIBLE_LIMIT && (
                <button
                  type="button"
                  className="tag keyword-show-more"
                  onClick={() => setShowAll((v) => !v)}
                  aria-expanded={showAll}
                >
                  {showAll ? "Show fewer" : `Show ${skills.length - VISIBLE_LIMIT} more`}
                </button>
              )}
            </div>
          </div>
        );
      })}

      {active && (
        <KeywordGapDrawer
          key={active.name}
          keyword={active.via ?? active.name}
          suggestions={suggestionsFor(active)}
          onClose={() => setActiveKeyword(null)}
          onApply={applyKeywordSuggestion}
          onDismiss={() => {}}
        />
      )}
    </div>
  );
}
