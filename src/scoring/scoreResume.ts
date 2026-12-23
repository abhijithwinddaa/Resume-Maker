import type { ResumeData, SectionKey } from "../types/resume.js";
import { pruneForExport, sectionHasContent } from "../utils/exportData.js";
import { DEFAULT_SECTION_LABELS } from "../types/resume.js";
import { checkResume, joinNames, MAX_FIXES, type Fix, type InstantCheck } from "./instantCheck.js";
import { isKnownHeading, readPlainResume } from "./plainText.js";
import { resumeToText, sectionLabel } from "./resumeText.js";

/**
 * Scores the resume in the editor. This is the only score the app shows, and
 * it is the free check's own score: the same reader, the same rules, no AI.
 */
export function scoreResume(resume: ResumeData, jobPost: string): InstantCheck {
  const check = scoreAsPrinted(resume, jobPost);
  const odd = oddHeadings(resume);
  if (odd.length === 0) return check;

  // Judge the rest as if the headings were clear, or every line under them
  // would be reported as missing.
  const { sectionLabels, ...rest } = resume;
  const clear = scoreAsPrinted(
    {
      ...rest,
      sectionLabels: Object.fromEntries(
        Object.entries(sectionLabels ?? {}).filter(([key]) => !odd.includes(key as SectionKey)),
      ),
    },
    jobPost,
  );
  const [first] = odd;
  const heading: Fix = {
    kind: "heading",
    title: `Rename "${sectionLabel(resume, first)}" to "${DEFAULT_SECTION_LABELS[first]}"`,
    detail: "Software looks for the usual headings. With this one, it can miss everything under it.",
    points: Math.max(0, clear.total - check.total),
  };
  return { ...check, fixes: [heading, ...clear.fixes].slice(0, MAX_FIXES) };
}

function scoreAsPrinted(resume: ResumeData, jobPost: string): InstantCheck {
  const { email, phone, linkedin, github, portfolio } = pruneForExport(resume).contact;
  const check = checkResume(readPlainResume(resumeToText(resume), [linkedin, github, portfolio]), jobPost);
  return {
    ...check,
    fixes: check.fixes.map((fix) => {
      if (fix.kind !== "contact") return fix;
      const missing = [!email.trim() && "email", !phone.trim() && "phone number"].filter((m): m is string => !!m);
      return {
        ...fix,
        ...(missing.length > 0
          ? { title: `Add your ${joinNames(missing)}`, detail: "Fill it in under Contact. Otherwise nobody can reach you." }
          : { title: "Check your email and phone number", detail: "One of them doesn't look complete. Correct it under Contact." }),
      };
    }),
  };
}

/** Sections with something in them whose heading the reader doesn't know. */
function oddHeadings(resume: ResumeData): SectionKey[] {
  const data = pruneForExport(resume);
  return data.sectionOrder.filter((key) => sectionHasContent(data, key) && !isKnownHeading(sectionLabel(data, key)));
}
