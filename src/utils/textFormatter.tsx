import React from "react";

import { tokenizeText } from "./formatTokens";

export function formatTextToReact(
  text: string,
  highlightKeywords?: string[],
): React.ReactNode {
  const tokens = tokenizeText(text);
  return tokens.map((token, i) => {
    let content: React.ReactNode = token.text;

    // ATS keyword highlighting inside token text
    if (highlightKeywords?.length && token.text) {
      content = applyKeywords(token.text, highlightKeywords);
    }

    if (token.bold) content = <strong key={i}>{content}</strong>;
    if (token.italic) content = <em key={i}>{content}</em>;
    if (token.highlight) content = <mark className="user-highlight" key={i}>{content}</mark>;

    return content;
  });
}

function applyKeywords(text: string, keywords: string[]): React.ReactNode {
  const sorted = [...keywords].sort((a, b) => b.length - a.length);
  const escapedKeywords = sorted.map((k) =>
    k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const pattern = new RegExp(`(${escapedKeywords.join("|")})`, "gi");

  const parts = text.split(pattern);
  return parts.map((part, i) => {
    const isHighlighted = escapedKeywords.some((k) =>
      new RegExp(`^${k}$`, "i").test(part),
    );
    return isHighlighted ? (
      <mark key={i} className="keyword-highlight">{part}</mark>
    ) : (
      part
    );
  });
}
