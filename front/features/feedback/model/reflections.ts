export type ReflectionEntry = {
  linkId: string;
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  quote: string | null;
  observation: string | null;
  nextStep: string | null;
};

export type Pair = { firstId: string; secondId: string };
export type ReflectionNote = Pair & { body: string; version: string };
export type ReflectionSheet = {
  entries: ReflectionEntry[];
  notes: ReflectionNote[];
  analysisAvailable?: boolean;
};

export type ReflectionInsight = Pair & {
  title: string;
  observation: string;
  firstEvidence: string;
  secondEvidence: string;
};
export type Analyze = (
  pair: Pair,
  signal: AbortSignal,
) => Promise<{ insight: ReflectionInsight } | { error: string } | null>;

export function hasMatchingEvidence(insight: ReflectionInsight, past: ReflectionEntry, recent: ReflectionEntry) {
  return (
    insight.firstId === past.linkId &&
    insight.secondId === recent.linkId &&
    [insight.title, insight.observation, insight.firstEvidence, insight.secondEvidence].every(
      (text) => typeof text === "string" && text.trim().length > 0,
    ) &&
    past.quote?.includes(insight.firstEvidence) &&
    recent.quote?.includes(insight.secondEvidence)
  );
}

export type ReflectionChange = Pair & ({ body: string; version: string | null } | { version: string });
export type ChangeResult = "saved" | "conflict" | "failed";

// Entries arrive newest first. Preserve the server's tie breaker for meetings on the same day.
export function reflectionPair(sheet: ReflectionSheet, selection?: Pair) {
  const { entries, notes } = sheet;
  const chosen = selection
    ? entries.filter((row) => row.linkId === selection.firstId || row.linkId === selection.secondId)
    : [];
  const current = chosen[0];
  const valid = chosen.length === 2 && current.sessionId !== chosen[1].sessionId;
  const recent = valid ? current : entries[0];
  const past = valid ? chosen[1] : entries.find((row) => row.sessionId !== recent.sessionId);
  if (!past) return null;
  const firstId = past.linkId;
  const secondId = recent.linkId;
  // Notes are stored in key order, independent of the meeting dates.
  const note = notes.find(
    (row) =>
      (row.firstId === firstId && row.secondId === secondId) ||
      (row.firstId === secondId && row.secondId === firstId),
  );
  return { past, recent, pair: { firstId, secondId }, note };
}
