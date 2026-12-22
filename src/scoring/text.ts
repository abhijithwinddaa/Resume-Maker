import { canonicalizeKeywordValue } from "../utils/keywordMatch.js";

/**
 * Text helpers for the code-based scorer. Everything here is deterministic:
 * the same input always produces the same tokens.
 */

/**
 * A deliberately small stemmer. It folds plurals and -ing/-ed forms so that
 * "tests", "tested" and "testing" compare equal, and leaves short words and
 * product names alone ("css", "redis", "spring").
 */
export function stemToken(token: string): string {
  if (!/^[a-z]+$/.test(token)) return token;

  if (token.length > 5 && token.endsWith("ing") && token.length - 3 >= 4) {
    return token.slice(0, -3);
  }
  if (token.length > 5 && token.endsWith("ed") && token.length - 2 >= 4) {
    return token.slice(0, -2);
  }
  if (token.length > 4 && token.endsWith("ies")) {
    return `${token.slice(0, -3)}y`;
  }
  if (
    token.length > 3 &&
    token.endsWith("s") &&
    !token.endsWith("ss") &&
    !token.endsWith("us") &&
    !token.endsWith("is")
  ) {
    return token.slice(0, -1);
  }
  return token;
}

/** Canonical, stemmed tokens: the form every comparison in the scorer uses. */
export function tokenize(text: string): string[] {
  const canonical = canonicalizeKeywordValue(text);
  if (!canonical) return [];
  return canonical.split(" ").map(stemToken);
}

/** Tokens joined and padded so a phrase can be found with a plain `includes`. */
export function padded(tokens: string[]): string {
  return ` ${tokens.join(" ")} `;
}

/**
 * True when `b` is `a` with exactly one typing slip: a wrong letter, a missing
 * or extra letter, or two neighbouring letters swapped.
 */
export function isOneEditApart(a: string, b: string): boolean {
  if (a === b) return false;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  if (la === lb) {
    const diffs: number[] = [];
    for (let i = 0; i < la; i++) {
      if (a[i] !== b[i]) diffs.push(i);
      if (diffs.length > 2) return false;
    }
    if (diffs.length === 1) return true;
    // Two differences count only when they are a swap of adjacent letters.
    return (
      diffs.length === 2 &&
      diffs[1] === diffs[0] + 1 &&
      a[diffs[0]] === b[diffs[1]] &&
      a[diffs[1]] === b[diffs[0]]
    );
  }

  const [short, long] = la < lb ? [a, b] : [b, a];
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < short.length && j < long.length) {
    if (short[i] === long[j]) {
      i++;
      j++;
    } else if (skipped) {
      return false;
    } else {
      skipped = true;
      j++;
    }
  }
  return true;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Case-sensitive, whole-word search in the text as the person wrote it. Used
 * for names that are also ordinary words ("Go", "Excel", "REST"), which must
 * not match "go", "excel at" or "the rest".
 */
export function containsExactCase(original: string, written: string): boolean {
  const pattern = new RegExp(
    `(?<![A-Za-z0-9])${escapeRegExp(written)}(?![A-Za-z0-9+#&])`,
  );
  return pattern.test(original);
}
