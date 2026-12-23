/** One spelling for the many ways people write a skill: "Node.js", "NodeJS", "node js". */
function normalizeKeywordValue(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalizeKeywordValue(value: string): string {
  return normalizeKeywordValue(value)
    .replace(/\bnode\s+js\b/g, "nodejs")
    .replace(/\breact\s+js\b/g, "reactjs")
    .replace(/\bnext\s+js\b/g, "nextjs")
    .replace(/\bexpress\s+js\b/g, "expressjs")
    .replace(/\bnest\s+js\b/g, "nestjs")
    .replace(/\bvue\s+js\b/g, "vuejs")
    .replace(/\bweb\s+sockets?\b/g, "websocket")
    .replace(/\bwebsockets\b/g, "websocket")
    .replace(/\brest\s+apis?\b/g, "rest api")
    .replace(/\bapis\b/g, "api")
    .replace(/\bllms\b/g, "llm")
    .replace(/\s+/g, " ")
    .trim();
}
