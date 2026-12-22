/* Turns the loose pieces of text in a PDF page back into lines, top to bottom.
   A PDF only stores where each piece is drawn, so lines, gaps and columns have
   to be worked out from positions. */

export interface TextPiece {
  text: string;
  /** Left edge and baseline, in points. `y` grows upwards, as in the PDF. */
  x: number;
  y: number;
  width: number;
  /** Font size in points. */
  size: number;
}

interface Segment {
  text: string;
  left: number;
  right: number;
  y: number;
}

/** Gaps in font sizes: a new word, and a jump to another column. */
const WORD_GAP = 0.15;
const COLUMN_GAP = 1.6;
const MIN_COLUMN_LINES = 5;
/** A full-width page has many lines crossing the middle; two columns few. */
const MAX_CROSSING = 0.15;
/** Name, title and contact lines above the columns. */
const MAX_HEADER_LINES = 4;
/** How close left edges must be, in points, to count as lined up. */
const SAME_EDGE = 3;
const DATE = /\b(19|20)\d\d\b|\bpresent\b|\bcgpa\b|%/i;

const topOf = (segments: Segment[]) => Math.max(...segments.map((s) => s.y));

/** Dates and places pushed to the right edge are part of their lines. A real
    column has lines that start at the same place, and isn't mostly dates. */
function isColumn(side: Segment[]): boolean {
  if (side.length < MIN_COLUMN_LINES) return false;
  if (side.filter((s) => DATE.test(s.text)).length > side.length / 2) return false;
  const linedUp = side.map((a) => side.filter((b) => Math.abs(a.left - b.left) <= SAME_EDGE).length);
  return Math.max(...linedUp) >= 0.4 * side.length;
}

function toSegments(pieces: TextPiece[]): Segment[] {
  const sorted = pieces
    .filter((piece) => piece.text.trim())
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: TextPiece[][] = [];
  for (const piece of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - piece.y) <= 0.4 * Math.min(row[0].size, piece.size)) row.push(piece);
    else rows.push([piece]);
  }

  const segments: Segment[] = [];
  for (const row of rows) {
    let current: Segment | null = null;
    for (const piece of [...row].sort((a, b) => a.x - b.x)) {
      const gap: number = current ? piece.x - current.right : 0;
      if (current && gap <= COLUMN_GAP * piece.size) {
        const space = gap > WORD_GAP * piece.size && !current.text.endsWith(" ") && !piece.text.startsWith(" ");
        current.text += (space ? " " : "") + piece.text;
        current.right = Math.max(current.right, piece.x + piece.width);
      } else {
        current = { text: piece.text, left: piece.x, right: piece.x + piece.width, y: row[0].y };
        segments.push(current);
      }
    }
  }
  return segments;
}

/** Where the gap between two columns is, or null for an ordinary page. */
function findColumnSplit(segments: Segment[], pageWidth: number): number | null {
  let best: { x: number; crossing: number } | null = null;
  for (let step = 20; step <= 80; step++) {
    const x = (pageWidth * step) / 100;
    const left = segments.filter((s) => s.right <= x);
    const right = segments.filter((s) => s.left >= x);
    const crossing = segments.length - left.length - right.length;
    if (crossing > MAX_CROSSING * segments.length || (best && crossing >= best.crossing)) continue;
    if (isColumn(left) && isColumn(right)) best = { x, crossing };
  }
  return best?.x ?? null;
}

/** Segments that share a row are one line: "Campus Labs" and its date. */
function toLines(segments: Segment[]): string[] {
  const lines: { y: number; text: string }[] = [];
  for (const segment of segments) {
    const last = lines[lines.length - 1];
    if (last && last.y === segment.y) last.text += ` ${segment.text}`;
    else lines.push({ y: segment.y, text: segment.text });
  }
  return lines.map((line) => line.text);
}

export function layoutText(pieces: TextPiece[], pageWidth: number): string {
  const segments = toSegments(pieces);
  const split = findColumnSplit(segments, pageWidth);
  if (split === null) return toLines(segments).join("\n");

  const crossing = segments.filter((s) => s.left < split && s.right > split);
  const left = segments.filter((s) => s.right <= split);
  const right = segments.filter((s) => s.left >= split);

  // A name across the top belongs to the page, not to one of the columns.
  const above = right.filter((s) => s.y > topOf(left));
  const header = new Set(above.length <= MAX_HEADER_LINES ? above : []);
  const start = Math.max(topOf(left), topOf(right.filter((s) => !header.has(s))));
  for (const segment of crossing) if (segment.y > start) header.add(segment);

  const rest = segments.filter((s) => !header.has(s));
  return [
    segments.filter((s) => header.has(s)),
    rest.filter((s) => s.left < split),
    rest.filter((s) => s.left >= split),
  ]
    .flatMap(toLines)
    .join("\n");
}
