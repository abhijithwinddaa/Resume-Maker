import { findRole } from "../scoring/roles";

/** What the resume is scored against: a picked role, a pasted job post, or nothing yet. */
export interface ScoreTarget {
  /** Empty when no job has been chosen. */
  post: string;
  /** Null unless a role from the list is picked. */
  roleLabel: string | null;
}

export function getScoreTarget(jdText: string, roleId: string | null): ScoreTarget {
  const role = findRole(roleId);
  return role ? { post: role.post, roleLabel: role.label } : { post: jdText.trim(), roleLabel: null };
}
