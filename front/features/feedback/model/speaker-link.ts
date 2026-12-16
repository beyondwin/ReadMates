export type SpeakerLink = {
  proposalId: string;
  blockKey: string;
  status: "PENDING" | "ACCEPTED";
  version: number;
  expiresAt: string | null;
};
export type LinkResult = { documentVersion: string; link: SpeakerLink | null };
export type HostChoices = {
  documentVersion: string;
  attendees: { membershipId: string; displayName: string; accountName: string }[];
  occupiedBlockKeys: string[];
  occupiedMembershipIds: string[];
};
export type LinkDecision = "ACCEPT" | "DECLINE" | "REMOVE";
