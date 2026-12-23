import { useMemo } from "react";
import { useAppStore } from "../store/appStore";
import { getScoreTarget, type ScoreTarget } from "../utils/scoreTarget";

export function useScoreTarget(): ScoreTarget {
  const jdText = useAppStore((s) => s.jdText);
  const targetRole = useAppStore((s) => s.targetRole);
  return useMemo(() => getScoreTarget(jdText, targetRole), [jdText, targetRole]);
}
