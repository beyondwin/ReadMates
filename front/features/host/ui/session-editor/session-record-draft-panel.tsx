import { feedbackTemplate, type RecordMeeting } from "../../model/record-composition";
import { RecordEntries } from "./record-entries";
import type { CSSProperties, JSX } from "react";
import type { SessionState } from "@/shared/model/readmates-types";
import {
  compatibilityVisibilityForExposure,
  sessionExposureFromCompatibility,
} from "@/features/host/model/session-exposure-model";
import { SessionExposureControls } from "../session-exposure-controls";
import {
  groupSessionRecordIssues,
  type DraftSaveState,
  type SessionRecordEditorSection,
} from "@/features/host/model/host-session-record-editor-model";

export type { DraftSaveState } from "@/features/host/model/host-session-record-editor-model";

export type SessionRecordDraftEntry = {
  membershipId: string;
  authorDisplayName: string;
  text: string;
};

export type SessionRecordDraftSnapshot = {
  schema: "readmates-session-record:v1";
  visibility: "HOST_ONLY" | "MEMBER_ONLY" | "MEMBER" | "PUBLIC";
  publicationSummary: string;
  highlights: SessionRecordDraftEntry[];
  oneLineReviews: SessionRecordDraftEntry[];
  feedbackDocument: {
    fileName: string;
    title: string;
    markdown: string;
  };
};

type ValidationSection = Exclude<SessionRecordEditorSection, "general">;

const validationSectionLabels: Record<ValidationSection, string> = {
  summary: "공개 요약",
  highlights: "하이라이트",
  reviews: "한줄평",
  feedback: "피드백 문서",
};

const validationSectionMessages: Record<ValidationSection, string> = {
  summary: "공개 요약을 입력하거나 내용을 확인해 주세요.",
  highlights: "하이라이트의 작성자와 내용을 확인해 주세요.",
  reviews: "한줄평의 작성자와 내용을 확인해 주세요.",
  feedback: "피드백 문서의 파일 이름, 제목, Markdown 본문을 확인해 주세요.",
};

const validationSectionOrder: ValidationSection[] = [
  "summary",
  "highlights",
  "reviews",
  "feedback",
];

function validationErrorId(section: ValidationSection) {
  return `session-record-${section}-error`;
}

function saveStateMessage(state: DraftSaveState) {
  return {
    idle: "내용을 수정하면 자동으로 저장합니다.",
    dirty: "저장 대기 중인 변경이 있습니다.",
    saving: "저장 중",
    saved: "저장됨",
    error: "저장되지 않은 변경이 있습니다.",
    stale: "화면의 내용이 최신 초안과 다를 수 있습니다.",
  }[state];
}

export type SessionRecordDraftPanelBodyProps = {
  snapshot: SessionRecordDraftSnapshot;
  meeting?: RecordMeeting;
  state?: SessionState;
  saveState: DraftSaveState;
  editingLocked?: boolean;
  validationIssues: string[];
  draftLiveBaseStale: boolean;
  onSnapshotChange: (snapshot: SessionRecordDraftSnapshot) => void;
  onReloadDraft: () => void | Promise<void>;
  onCopyInput: () => void | Promise<void>;
  onRebaseDraft?: () => void | Promise<void>;
  rebasePending?: boolean;
  rebaseError?: string | null;
};

export function SessionRecordDraftPanelBody({
  snapshot,
  meeting,
  state,
  saveState,
  editingLocked = false,
  validationIssues,
  draftLiveBaseStale,
  onSnapshotChange,
  onReloadDraft,
  onCopyInput,
  onRebaseDraft,
  rebasePending = false,
  rebaseError = null,
}: SessionRecordDraftPanelBodyProps): JSX.Element {
  const issuesBySection = groupSessionRecordIssues(validationIssues);
  const invalidSections = validationSectionOrder.filter(
    (section) => issuesBySection[section].length > 0,
  );
  const isSectionInvalid = (section: ValidationSection) =>
    issuesBySection[section].length > 0;
  const errorDescriptionId = (section: ValidationSection) =>
    isSectionInvalid(section) ? validationErrorId(section) : undefined;
  const exposure = sessionExposureFromCompatibility(state ?? "DRAFT", snapshot.visibility);
  // Stays focusable while locked, so keyboard focus is kept when a reload fails.
  const reloadButton = (
    <button
      className="btn btn-quiet btn-sm"
      type="button"
      aria-disabled={editingLocked || undefined}
      onClick={() => {
        if (!editingLocked) void onReloadDraft();
      }}
    >
      최신 초안 불러오기
    </button>
  );
  return (
    <div
      role="region"
      aria-label="공통 초안 편집기"
      aria-busy={editingLocked || undefined}
      className="stack"
      style={{ "--stack": "18px", minWidth: 0 } as CSSProperties}
    >
      <div
        role={saveState === "error" || saveState === "stale" || draftLiveBaseStale ? "alert" : "status"}
        className="surface-quiet small"
        data-navigation-blocked={saveState === "error" || saveState === "stale" || saveState === "dirty"}
        style={{ padding: 14, minWidth: 0, overflowWrap: "anywhere" }}
      >
        {draftLiveBaseStale ? "모임 기본 정보 또는 현재 적용본이 변경되어 초안을 다시 확인해야 합니다. " : null}
        {saveStateMessage(saveState)}
        {draftLiveBaseStale && onRebaseDraft ? (
          <div className="stack" style={{ "--stack": "8px", marginTop: 10 } as CSSProperties}>
            <p className="small" style={{ margin: 0 }}>
              현재 적용된 기록과 최신 모임 정보를 확인한 뒤 초안의 기준을 갱신해 주세요.
            </p>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <button
                className="btn btn-quiet btn-sm"
                type="button"
                disabled={editingLocked || rebasePending || saveState !== "saved"}
                onClick={() => void onRebaseDraft()}
              >
                {rebasePending ? "최신 정보 확인 중…" : "최신 정보 확인 완료"}
              </button>
            </div>
            {rebaseError ? <span className="small">{rebaseError}</span> : null}
          </div>
        ) : null}
        {saveState === "error" ? (
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              className="btn btn-quiet btn-sm"
              type="button"
              disabled={editingLocked}
              onClick={() => onSnapshotChange(snapshot)}
            >
              저장 다시 시도
            </button>
            {reloadButton}
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => void onCopyInput()}>
              내 입력 복사
            </button>
          </div>
        ) : null}
        {saveState === "stale" ? (
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {reloadButton}
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => void onCopyInput()}>
              내 입력 복사
            </button>
          </div>
        ) : null}
      </div>

      {invalidSections.length > 0 ? (
        <nav aria-label="초안 검증 오류" className="surface-quiet" style={{ padding: 14 }}>
          <div className="tiny" style={{ marginBottom: 8 }}>확인이 필요한 섹션</div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {invalidSections.map((section) => (
              <a
                key={section}
                className="btn btn-quiet btn-sm"
                href={`#session-record-${section}`}
              >
                {validationSectionLabels[section]} 오류
              </a>
            ))}
          </div>
        </nav>
      ) : null}

      <SessionExposureControls
        state={state ?? "DRAFT"}
        accessScope={exposure.accessScope}
        siteVisibility={exposure.siteVisibility}
        disabled={editingLocked || saveState === "saving"}
        onAccessScopeChange={(nextAccessScope) => onSnapshotChange({
          ...snapshot,
          visibility: compatibilityVisibilityForExposure(nextAccessScope, exposure.siteVisibility),
        })}
        onSiteVisibilityChange={(nextSiteVisibility) => onSnapshotChange({
          ...snapshot,
          visibility: compatibilityVisibilityForExposure(exposure.accessScope, nextSiteVisibility),
        })}
      />

      <label
        id="session-record-summary"
        className="stack"
        style={{ "--stack": "6px", minWidth: 0 } as CSSProperties}
      >
        <span className="field-label">공개 요약</span>
        {isSectionInvalid("summary") ? (
          <span
            id={validationErrorId("summary")}
            className="small"
            style={{ color: "var(--danger)" }}
          >
            {validationSectionMessages.summary}
          </span>
        ) : null}
        <textarea
          id="session-record-summary-input"
          className="input"
          aria-label="공개 요약"
          aria-invalid={isSectionInvalid("summary") || undefined}
          aria-describedby={errorDescriptionId("summary")}
          rows={6}
          readOnly={editingLocked}
          value={snapshot.publicationSummary}
          style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
          onChange={(event) => onSnapshotChange({
            ...snapshot,
            publicationSummary: event.target.value,
          })}
        />
      </label>

      <section
        id="session-record-highlights"
        className="stack"
        aria-describedby={errorDescriptionId("highlights")}
        style={{ "--stack": "8px", minWidth: 0 } as CSSProperties}
      >
        <h3 className="h4" style={{ margin: 0 }}>하이라이트</h3>
        {isSectionInvalid("highlights") ? (
          <p
            id={validationErrorId("highlights")}
            className="small"
            style={{ margin: 0, color: "var(--danger)" }}
          >
            {validationSectionMessages.highlights}
          </p>
        ) : null}
        <RecordEntries kind="highlights" entries={snapshot.highlights} attendees={meeting?.attendees ?? []}
          errorId={errorDescriptionId("highlights")} locked={editingLocked}
          onChange={entries => onSnapshotChange({ ...snapshot, highlights: entries })} />
      </section>

      <section
        id="session-record-reviews"
        className="stack"
        aria-describedby={errorDescriptionId("reviews")}
        style={{ "--stack": "8px", minWidth: 0 } as CSSProperties}
      >
        <h3 className="h4" style={{ margin: 0 }}>한줄평</h3>
        {isSectionInvalid("reviews") ? (
          <p
            id={validationErrorId("reviews")}
            className="small"
            style={{ margin: 0, color: "var(--danger)" }}
          >
            {validationSectionMessages.reviews}
          </p>
        ) : null}
        <RecordEntries kind="oneLineReviews" entries={snapshot.oneLineReviews} attendees={meeting?.attendees ?? []}
          errorId={errorDescriptionId("reviews")} locked={editingLocked}
          onChange={entries => onSnapshotChange({ ...snapshot, oneLineReviews: entries })} />
      </section>

      <section
        id="session-record-feedback"
        className="stack"
        aria-describedby={errorDescriptionId("feedback")}
        style={{ "--stack": "8px", minWidth: 0 } as CSSProperties}
      >
        <h3 className="h4" style={{ margin: 0 }}>피드백 문서</h3>
        <p className="small">피드백은 공개 사이트에 올라가지 않습니다. 참여자가 여럿이면 ‘### 01.’부터 끝까지 복사해 번호와 내용을 바꾸세요.</p>
        {meeting && !snapshot.feedbackDocument.markdown.trim() && (
          <button className="btn btn-quiet btn-sm nr-feedback-template" type="button" disabled={editingLocked} onClick={() => {
            const template = feedbackTemplate(meeting);
            onSnapshotChange({ ...snapshot, feedbackDocument: {
              fileName: snapshot.feedbackDocument.fileName || "feedback.md",
              title: snapshot.feedbackDocument.title || template.title,
              markdown: template.markdown,
            } });
            document.getElementById("record-feedback-body")?.focus();
          }}>피드백 양식 넣기</button>
        )}
        {isSectionInvalid("feedback") ? (
          <p
            id={validationErrorId("feedback")}
            className="small"
            style={{ margin: 0, color: "var(--danger)" }}
          >
            {validationSectionMessages.feedback}
          </p>
        ) : null}
        <label className="stack" style={{ "--stack": "5px", minWidth: 0 } as CSSProperties}>
          <span className="tiny">파일 이름</span>
          <input
            className="input"
            aria-label="피드백 파일 이름"
            aria-invalid={isSectionInvalid("feedback") || undefined}
            aria-describedby={errorDescriptionId("feedback")}
            readOnly={editingLocked}
            value={snapshot.feedbackDocument.fileName}
            style={{ minWidth: 0, maxWidth: "100%" }}
            onChange={(event) => onSnapshotChange({
              ...snapshot,
              feedbackDocument: { ...snapshot.feedbackDocument, fileName: event.target.value },
            })}
          />
        </label>
        <label className="stack" style={{ "--stack": "5px", minWidth: 0 } as CSSProperties}>
          <span className="tiny">문서 제목</span>
          <input
            className="input"
            aria-label="피드백 문서 제목"
            aria-invalid={isSectionInvalid("feedback") || undefined}
            aria-describedby={errorDescriptionId("feedback")}
            readOnly={editingLocked}
            value={snapshot.feedbackDocument.title}
            style={{ minWidth: 0, maxWidth: "100%" }}
            onChange={(event) => onSnapshotChange({
              ...snapshot,
              feedbackDocument: { ...snapshot.feedbackDocument, title: event.target.value },
            })}
          />
        </label>
        <label className="stack" style={{ "--stack": "5px", minWidth: 0 } as CSSProperties}>
          <span className="tiny">Markdown 본문</span>
          <textarea
            className="input"
            id="record-feedback-body"
            aria-label="피드백 Markdown 본문"
            aria-invalid={isSectionInvalid("feedback") || undefined}
            aria-describedby={errorDescriptionId("feedback")}
            rows={12}
            readOnly={editingLocked}
            value={snapshot.feedbackDocument.markdown}
            style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
            onChange={(event) => onSnapshotChange({
              ...snapshot,
              feedbackDocument: { ...snapshot.feedbackDocument, markdown: event.target.value },
            })}
          />
        </label>
      </section>
    </div>
  );
}
