export type Question = {
  questionId: string;
  questionVersion: number;
  authorName: string;
  avatarKey: string;
  text: string;
  draftThought: string | null;
};
export type RoundItem = Question & { status: "PENDING" | "DISCUSSED" | "DEFERRED" };
export type Round = {
  sessionId: string;
  phase: "READY" | "LIVE" | "ENDED";
  version: number;
  current: Question | null;
  questions?: RoundItem[];
};
export type RoundAction = "START" | "SELECT" | "DISCUSS" | "DEFER" | "RESET" | "END" | "RESUME";
export type RoundCommand = ReturnType<typeof commandFor>;

export function canEnterRound(
  auth: { authenticated: boolean; role: string | null; membershipStatus: string | null; approvalState: string | null;
    userId: string | null; membershipId: string | null },
  session: { sessionId: string; attendees: { membershipId: string; participationStatus?: string | null }[] } | null,
  id: string,
  host: boolean,
) {
  return Boolean(auth.authenticated && auth.userId && auth.membershipId &&
    auth.membershipStatus === "ACTIVE" && auth.approvalState === "ACTIVE" &&
    (auth.role === "HOST" || (!host && auth.role === "MEMBER")) &&
    session?.sessionId === id && session.attendees.some((person) =>
      person.membershipId === auth.membershipId && (person.participationStatus ?? "ACTIVE") === "ACTIVE"));
}

export function commandFor(action: RoundAction, state: Round, target?: Question) {
  return { requestId: crypto.randomUUID(), expectedVersion: state.version, action,
    ...(target && { questionId: target.questionId, questionVersion: target.questionVersion }) };
}

export function counts(items: RoundItem[]) {
  const discussed = items.filter((q) => q.status === "DISCUSSED").length;
  const deferred = items.filter((q) => q.status === "DEFERRED").length;
  return { discussed, deferred, pending: items.length - discussed - deferred };
}

export function latestVersion(previous: Round | undefined, next: Round) {
  return previous && previous.version > next.version ? previous : next;
}
