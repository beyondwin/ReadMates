import type { ReadingBook, Passage } from "../api/personal-reading-contracts";

export function recordedBooks(books: ReadingBook[]) {
  return books
    .filter((b) => b.attended || b.progress !== null || b.line || b.review || b.passages.length || b.questions.length)
    .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number);
}

export function readingYears(books: ReadingBook[]) {
  const completed = recordedBooks(books).filter((book) => !book.open);
  return [...new Set(completed.map((book) => book.date.slice(0, 4)))]
    .sort()
    .reverse()
    .map((year) => {
      const entries = completed.filter((book) => book.date.startsWith(year + "-"));
      return {
        year,
        entries,
        finished: entries.filter((book) => book.progress === 100).length,
        questions: entries.reduce((sum, b) => sum + b.questions.length, 0),
        passages: entries.reduce((sum, b) => sum + b.passages.length, 0),
      };
    });
}

export function insertPassage(draft: string[], passage: Passage, limit: number) {
  const next = draft.slice();
  const blank = next.findIndex((text) => !text.trim());
  const index = blank < 0 ? next.length : blank;
  if (index >= limit) return null;
  next[index] = "“" + passage.text + "” (" + passage.page + "쪽)\n";
  return { next, index };
}

export function readingFile(books: ReadingBook[]) {
  return JSON.stringify(
    books.map(({ date, title, author, number, attended, progress, line, review, questions, passages }) => ({
      date,
      title,
      author,
      number,
      attended,
      progress,
      line,
      review,
      questions,
      passages: passages.map(({ page, text }) => ({ page, text })),
    })),
    null,
    2,
  );
}
export type { ReadingBook, Passage, PassageChange } from "../api/personal-reading-contracts";
