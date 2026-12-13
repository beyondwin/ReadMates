import { readmatesFetch } from "@/shared/api/client";
import { book, type PassageChange } from "./personal-reading-contracts";
const path = "/api/me/reading";
export async function fetchReading(clubSlug?: string) {
  return book.array().parse(await readmatesFetch(path, undefined, { clubSlug }));
}
export function savePassage(change: PassageChange, clubSlug?: string) {
  const base = path + "/passages";
  if ("remove" in change) {
    const { id, revision } = change.remove;
    return readmatesFetch<void>(
      base + "/" + encodeURIComponent(id) + "?revision=" + revision,
      { method: "DELETE" },
      { clubSlug },
    );
  }
  const { id, ...input } = change;
  return readmatesFetch<void>(
    id ? base + "/" + encodeURIComponent(id) : base,
    { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    { clubSlug },
  );
}
