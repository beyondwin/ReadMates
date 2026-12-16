import { archiveSearchKey } from "./archive-model";
import type { ReadingBook } from "./reading-year";

export const recordKinds = ["질문", "밑줄", "한줄평", "서평"] as const;
export const initialFilters = { year: "", kind: "", keyword: "" };
export type RecordFilters = typeof initialFilters;
export type RecordPosition = { filters: RecordFilters; sessionId: string; questionId?: string; limit: number };

// Return only a short excerpt around the hit. A CSS clamp alone can hide a match late in a long review.
function excerpt(text: string, hit: number) {
  if (text.length <= 80) return text;
  const chars = Array.from(text.normalize("NFC"));
  let start = 0;
  let remaining = hit - 14;
  while (remaining > 0 && start < chars.length) {
    const char = chars[start++];
    if (char.trim()) remaining -= char.length;
  }
  return (
    (start > 0 ? "…" : "") +
    chars.slice(start, start + 80).join("") +
    (start + 80 < chars.length ? "…" : "")
  );
}

type Line = [label: string, text: string];

function preview(book: ReadingBook, kind: string, term: string) {
  const lines: Line[] = [];
  if (!kind || kind === "질문") for (const text of book.questions) lines.push(["질문", text]);
  if (!kind || kind === "밑줄") for (const passage of book.passages) lines.push(["밑줄", passage.text]);
  if ((!kind || kind === "한줄평") && book.line) lines.push(["한줄평", book.line]);
  if ((!kind || kind === "서평") && book.review) lines.push(["서평", book.review]);
  if (kind && !lines.length) return null;
  if (!term) return lines[0]?.[1] || (book.attended ? "출석" : "읽기 " + book.progress + "%");
  lines.push(["제목", book.title], ["저자", book.author]);
  for (const [label, text] of lines) {
    const index = archiveSearchKey(text).indexOf(term);
    if (index >= 0) return label + " · " + excerpt(text, index);
  }
  return null;
}

export function findRecords(books: ReadingBook[], { year, kind, keyword }: RecordFilters) {
  const term = archiveSearchKey(keyword);
  const matches = [];
  for (const book of books) {
    if (year && !book.date.startsWith(year + "-")) continue;
    const text = preview(book, kind, term);
    if (text) matches.push({ book, preview: text });
  }
  return matches;
}
