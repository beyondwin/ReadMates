export type AdminNotificationStatusSummary = {
  held?: number;
  heldOverDay?: number;
  waitingOverTwoMinutes?: number;
  pending: number;
  active: number;
  failed: number;
  dead: number;
  sentOrPublishedLast24h: number;
};

export type AdminNotificationClubRef = {
  clubId: string;
  slug: string;
  name: string;
};

export type MailWorkerActivity = {
  state: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  processedCount: number | null;
};

export type AdminNotificationOperationsSnapshot = {
  mailWorker?: MailWorkerActivity | null;
  generatedAt: string;
  outboxSummary: AdminNotificationStatusSummary;
  deliverySummary: AdminNotificationStatusSummary;
  relaySummary: {
    publishing: number;
    sending: number;
    stalePublishing: number;
    staleSending: number;
  };
  failureClusters: Array<{
    safeErrorCode: string;
    status: string;
    count: number;
    latestAt: string | null;
  }>;
  clubHealth: Array<{
    clubId: string;
    slug: string;
    name: string;
    pending: number;
    failed: number;
    dead: number;
    lastSuccessAt: string | null;
  }>;
  recentManualDispatches: Array<{
    manualDispatchId: string;
    eventId: string;
    clubId: string;
    clubName: string;
    eventType: string;
    eventStatus: string;
    targetCount: number;
    createdAt: string;
  }>;
};

export type AdminNotificationOutboxEvent = {
  waitingSeconds?: number | null;
  sessionNumber?: number | null;
  eventId: string;
  club: AdminNotificationClubRef;
  eventType: string;
  source: "AUTOMATIC" | "MANUAL" | "HOST_CONFIRMED";
  status: string;
  attemptCount: number;
  nextAttemptAt: string | null;
  createdAt: string;
  updatedAt: string;
  safeErrorCode: string | null;
  manualDispatch: null | {
    manualDispatchId: string;
    requestedBy: string;
    targetCount: number;
    expectedInAppCount?: number | null;
    expectedEmailCount?: number | null;
  };
};

export type RecordDeliveryRecovery = {
  clubId: string;
  eventId: string;
  manualDispatchId: string;
  appCount: number;
  emailCount: number;
};

export type MailReconciliation = {
  clubId: string;
  eventId: string;
  deliveryId: string;
  attemptId: string;
  decision: "ACCEPTED" | "REJECTED" | "REOPEN";
  previousDecision?: "ACCEPTED" | "REJECTED";
  reason?: "MISREAD" | "CONFLICTING_LOG";
  reviewId?: string;
};

export type MailCheck = "WAITING_LOG" | "NO_REFERENCE" | "OWNER_REVIEW";
export type MailHandoff = {
  key: string;
  version: number;
  ownerReason?: "ACCESS_LOST" | "INACTIVE" | "REQUESTED" | null;
  assignment: "FREE" | "MINE" | "OTHER";
  lastCheck: MailCheck | null;
  checkedAt: string | null;
  changedAt: string | null;
  closingCaseId: string | null;
};
export type MailHandoffRequest = Pick<MailHandoff, "key" | "version"> & {
  action: MailCheck | "TAKE" | "RELEASE";
  clubId: string;
  eventId: string;
  deliveryId: string;
};

export type AdminNotificationDelivery = {
  handoff?: MailHandoff | null;
  attemptSuffix?: string | null;
  heldMinutes?: number | null;
  providerDecision?: "ACCEPTED" | "REJECTED" | null;
  reviewId?: string | null;
  sessionNumber?: number | null;
  eventType?: string | null;
  deliveryId: string;
  eventId: string;
  club: AdminNotificationClubRef;
  channel: "EMAIL" | "IN_APP";
  status: string;
  maskedRecipient: string | null;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
  safeErrorCode: string | null;
};

export type AdminNotificationReplayPreview = {
  previewId: string;
  selectionHash: string;
  matchedCount: number;
  excludedCount: number;
  estimatedByStatus: Record<string, number>;
  warnings: string[];
  expiresAt: string;
};

export type AdminNotificationFilters = {
  eventId?: string;
  clubId?: string;
  eventStatus?: string;
  waitingOnly?: boolean;
  heldOnly?: boolean;
  unassignedOnly?: boolean;
  ownerReviewOnly?: boolean;
  deliveryStatus?: string;
  channel?: "EMAIL" | "IN_APP";
  cursor?: string;
};

export type AdminNotificationReplayFilter = {
  eventId?: string;
  clubId?: string;
  deliveryStatus?: string;
  channel?: "EMAIL" | "IN_APP";
};

export type AdminNotificationReplayConfirmRequest = {
  previewId: string;
  selectionHash: string;
  reason: string;
};

export type AdminNotificationReplayConfirmResult = {
  replayedCount: number;
  skippedCount: number;
  selectionHash: string;
};

export type AdminNotificationReplayOutcome = {
  confirmedAt: string;
  replayedCount: number;
  skippedCount: number;
  pending: number;
  sending: number;
  sent: number;
  failed: number;
  dead: number;
  skipped: number;
  unknown: number;
};

export function replayReasonTooLong(reason: string) {
  const text = reason.trim();
  return Array.from(text).length > 500 || new TextEncoder().encode(text).length > 1000;
}
