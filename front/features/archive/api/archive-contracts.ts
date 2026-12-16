import type { PagedResponse } from "@/shared/model/paging";

export type MemberRole = "HOST" | "MEMBER";
export type MembershipStatus = "INVITED" | "VIEWER" | "ACTIVE" | "SUSPENDED" | "LEFT" | "INACTIVE";
export type AttendanceStatus = "UNKNOWN" | "ATTENDED" | "ABSENT";
export type SessionState = "DRAFT" | "OPEN" | "PUBLISHED" | "CLOSED";
export type CurrentSessionPolicy = "APPLY_NOW" | "NEXT_SESSION";

export type MemberProfileErrorCode =
  | "DISPLAY_NAME_DUPLICATE"
  | "DISPLAY_NAME_REQUIRED"
  | "DISPLAY_NAME_TOO_LONG"
  | "DISPLAY_NAME_INVALID"
  | "DISPLAY_NAME_RESERVED"
  | "AVATAR_KEY_REQUIRED"
  | "AVATAR_KEY_INVALID"
  | "AUTHENTICATION_REQUIRED"
  | "MEMBER_NOT_FOUND"
  | "MEMBERSHIP_NOT_ALLOWED";

export type UpdateMemberProfileRequest = {
  displayName: string;
  avatarKey: string;
};

export type UpdateMemberAvatarRequest = { avatarKey: string };

export type MemberProfileResponse = {
  membershipId: string;
  displayName: string;
  accountName: string;
  profileImageUrl: string | null;
  avatarKey: string;
};

export type ArchiveSessionItem = {
  sessionId: string;
  sessionNumber: number;
  title: string;
  bookTitle: string;
  bookAuthor: string;
  bookImageUrl: string | null;
  date: string;
  attendance: number;
  total: number;
  published: boolean;
  summaryExcerpt?: string | null;
  state: SessionState;
  feedbackDocument?: MemberArchiveFeedbackDocumentStatus;
};

export type ArchiveSessionPage = PagedResponse<ArchiveSessionItem>;

export type MemberArchiveHighlightItem = {
  text: string;
  sortOrder: number;
  authorName: string | null;
  authorShortName: string | null;
  avatarKey: string;
};

export type MemberArchiveQuestionItem = {
  questionId?: string;
  priority: number;
  text: string;
  draftThought: string | null;
  authorName: string;
  authorShortName: string;
  avatarKey: string;
};

export type MemberArchiveCheckinItem = {
  readingProgress: number;
};

export type MemberArchiveOneLinerItem = {
  authorName: string;
  authorShortName: string;
  avatarKey: string;
  text: string;
};

export type MemberArchiveOneLineReview = {
  text: string;
};

export type MemberArchiveLongReview = {
  body: string;
};

export type MemberArchiveFeedbackDocumentStatus = {
  available: boolean;
  readable: boolean;
  lockedReason: "NOT_AVAILABLE" | "ACTIVE_MEMBERSHIP_REQUIRED" | null;
  title: string | null;
  uploadedAt: string | null;
};

export type MemberArchiveSessionDetailResponse = {
  sessionId: string;
  sessionNumber: number;
  title: string;
  bookTitle: string;
  bookAuthor: string;
  bookImageUrl: string | null;
  date: string;
  state: SessionState;
  locationLabel: string;
  attendance: number;
  total: number;
  myAttendanceStatus: AttendanceStatus | null;
  isHost: boolean;
  publicSummary: string | null;
  publicHighlights: MemberArchiveHighlightItem[];
  clubQuestions: MemberArchiveQuestionItem[];
  clubOneLiners: MemberArchiveOneLinerItem[];
  publicOneLiners: MemberArchiveOneLinerItem[];
  myQuestions: MemberArchiveQuestionItem[];
  myCheckin: MemberArchiveCheckinItem | null;
  myOneLineReview: MemberArchiveOneLineReview | null;
  myLongReview: MemberArchiveLongReview | null;
  feedbackDocument: MemberArchiveFeedbackDocumentStatus;
};

export type MyArchiveQuestionItem = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  priority: number;
  text: string;
  draftThought: string | null;
};

export type MyArchiveQuestionPage = PagedResponse<MyArchiveQuestionItem>;

export type MyArchiveReviewItem = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  kind: "LONG_REVIEW";
  text: string;
};

export type MyArchiveReviewPage = PagedResponse<MyArchiveReviewItem>;

export type FeedbackDocumentListItem = {
  sessionId: string;
  sessionNumber: number;
  title: string;
  bookTitle: string;
  bookAuthor?: string | null;
  bookImageUrl?: string | null;
  date: string;
  fileName: string;
  uploadedAt: string;
};

export type FeedbackDocumentListPage = PagedResponse<FeedbackDocumentListItem>;

export type NoteFeedItem = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  authorName: string | null;
  authorShortName: string | null;
  avatarKey: string;
  kind: "QUESTION" | "ONE_LINE_REVIEW" | "LONG_REVIEW" | "HIGHLIGHT";
  text: string;
};

export type NoteFeedPage = PagedResponse<NoteFeedItem>;

export type NoteSessionItem = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  date: string;
  questionCount: number;
  oneLinerCount: number;
  longReviewCount: number;
  highlightCount: number;
  totalCount: number;
};

export type NoteSessionPage = PagedResponse<NoteSessionItem>;

export type MyRecentAttendanceStatus = "ATTENDED" | "ABSENT" | "UNKNOWN";

export type MyRecentAttendance = {
  sessionNumber: number;
  attended: boolean;
  attendanceStatus: MyRecentAttendanceStatus;
  readingProgress: number;
};

export type MyPageResponse = {
  avatarKey: string;
  displayName: string;
  accountName: string;
  email: string;
  role: MemberRole;
  membershipStatus: MembershipStatus;
  clubName: string | null;
  joinedAt: string;
  sessionCount: number;
  totalSessionCount: number;
  completedReadingCount: number;
  currentSessionId: string | null;
  recentAttendances: MyRecentAttendance[];
};

export type MyJourneyFeedbackDocument = {
  available: boolean;
  readable: boolean;
  lockedReason: "NOT_AVAILABLE" | "ACTIVE_MEMBERSHIP_REQUIRED" | null;
};

export type MyJourneyItem = {
  sessionId: string;
  sessionNumber: number;
  bookTitle: string;
  bookAuthor: string;
  bookImageUrl: string | null;
  date: string;
  readingProgress: number | null;
  questionCount: number;
  reviewCount: number;
  feedbackDocument: MyJourneyFeedbackDocument;
};

export type MyJourneySummary = {
  attendedSessionCount: number;
  completedReadingCount: number;
  questionCount: number;
  reviewCount: number;
  readableFeedbackDocumentCount: number;
};

export type MyJourneyPage = PagedResponse<MyJourneyItem> & {
  summary: MyJourneySummary;
};
