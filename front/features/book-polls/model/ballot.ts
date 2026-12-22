export type Book = { title: string; author: string };
export type Poll = {
  id: string;
  readingDate: string;
  deadline: string;
  closed: boolean;
  selected: number | null;
  reason: string | null;
  books: (Book & { position: number; votes: number })[];
  myVote: number | null;
  hostSessionId?: string | null;
  currentMeeting?: boolean;
  meetingDate?: string | null;
};
export type PollAction =
  | { type: "create"; books: Book[]; readingDate: string; deadline: string }
  | { type: "suggest"; id: string; book: Book }
  | { type: "vote"; id: string; position: number | null }
  | { type: "close"; id: string }
  | { type: "select"; id: string; position: number; reason: string };

export const choiceChange = (mine: number | null, choice: number) => (mine === choice ? null : choice);

export function canSelect(votes: number[], position: number | null, reason: string) {
  if (position === null || votes[position - 1] === undefined) return false;
  return votes[position - 1] === Math.max(...votes) || Boolean(reason.trim());
}

export const maxCandidates = 8;

export function candidateField(value: string) {
  if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value)) return "";
  const normalized = value.normalize("NFC").replace(/\p{Z}+/gu, " ").trim();
  return normalized.length <= 255 ? normalized : "";
}

export function candidate(book: Book) {
  const title = candidateField(book.title);
  const author = candidateField(book.author);
  return title && author ? { title, author } : null;
}

// The API keeps display typography but compares both fields without spaces or case.
export function comparisonKey(value: string) {
  return value.normalize("NFKC").replace(/\s/gu, "").toLowerCase();
}

export function candidateKey(book: Book) {
  return JSON.stringify([comparisonKey(book.title), comparisonKey(book.author)]);
}

export function validatedBooks(books: Book[]) {
  if (books.length < 2 || books.length > maxCandidates) return null;
  const rows = books.map(candidate).filter((b) => b !== null);
  return rows.length === books.length && new Set(rows.map(candidateKey)).size === rows.length ? rows : null;
}
