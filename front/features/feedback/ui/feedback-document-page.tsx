import { ReaderIcon, ReaderPortrait } from "@readmates/design-system";

import { ReaderClubName } from "@/shared/ui/reader-club";
import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { FeedbackDocumentView, FeedbackUnavailableReason } from "@/features/feedback/model/feedback-document-model";
import {
  appFeedbackHref,
  archiveReportReturnTarget,
  feedbackUnavailableCopy,
  readmatesReturnState,
  type ReadmatesReturnTarget,
} from "@/features/feedback/model/feedback-document-model";
import {
  feedbackParticipantAnchor,
  feedbackSectionIds,
  hasFeedbackGroupSections,
  splitTrailingTimestamp,
} from "@/features/feedback/model/feedback-document-model";
import { Link } from "@/features/feedback/ui/feedback-link";
import {
  FeedbackGroupLabel,
  FeedbackGroupSection,
  FeedbackHighlightsSection,
  FeedbackJumpNav,
  FeedbackOverviewFields,
  FeedbackTrendSection,
  ParticipantBadges,
  ParticipantJourney,
  ParticipantSessionQuotes,
  feedbackDocumentV2Styles,
} from "@/features/feedback/ui/feedback-document-v2-sections";
import { feedbackDocumentPdfDownloadsEnabled } from "@/shared/config/readmates-feature-flags";

type FeedbackDocumentPageProps = {
  renderLinks?: (showSpeaker: (speakerNumber: number) => void) => ReactNode;
  document: FeedbackDocumentView;
  printMode?: boolean;
  returnTarget?: ReadmatesReturnTarget;
  presentation?: "member" | "hostPreview";
};

type FeedbackDocumentUnavailablePageProps = {
  reason: FeedbackUnavailableReason;
  onRetry?: () => void;
  printMode?: boolean;
  returnTarget?: ReadmatesReturnTarget;
  presentation?: "member" | "hostPreview";
};

export default function FeedbackDocumentPage({
  document,
  printMode = false,
  returnTarget = archiveReportReturnTarget,
  renderLinks = () => null,
  presentation = "member",
}: FeedbackDocumentPageProps) {
  return <FeedbackReader key={document.sessionId} {...{ document, printMode, returnTarget, presentation, renderLinks }} />;
}

function FeedbackReader({ document, printMode, returnTarget, presentation, renderLinks }: Required<FeedbackDocumentPageProps>) {
  const clubName = useContext(ReaderClubName);
  const generatedSubtitle = document.bookTitle + " · " + document.date.replaceAll("-", ".");
  const subtitle = presentation === "member" && document.subtitle === generatedSubtitle
    ? document.date.replace(/^\d{4}-0?(\d{1,2})-0?(\d{1,2})$/, "$1월 $2일") + " · " + document.bookTitle
    : document.subtitle;
  // Never infer the signed-in reader from a speaker's name or position.
  const [selection, select] = useState<number | null>(() =>
    !printMode && document.participants.length > 1 ? document.participants[0].number : null,
  );
  const selected = !printMode && document.participants.some(person => person.number === selection) ? selection : null;
  const feedbackHref = appFeedbackHref(document.sessionId);
  const returnState = readmatesReturnState(returnTarget);
  const allowDownload = presentation === "member" && feedbackDocumentPdfDownloadsEnabled;
  const showHeaderActions = printMode && allowDownload;
  const hasGroupSections = hasFeedbackGroupSections(document);
  const reviewing = presentation === "hostPreview" && !printMode;
  const opening = (
    <ObserverNotes
      notes={document.observerNotes}
      overview={document.overview ?? []}
      illustrated={printMode && presentation === "member"}
    />
  );
  const overview = (
      <div className="nr-feedback-overview stack" data-excluded={selected !== null}>
        {!printMode && opening}
        {printMode ? (
          <DocumentMeta document={document} />
        ) : (
          <details className="nr-document-info">
            <summary>모임 정보{hasGroupSections ? "와 목차" : ""}</summary>
            <p>{document.title}</p>
            <DocumentMeta document={document} />
            {hasGroupSections && <FeedbackJumpNav document={document} />}
          </details>
        )}
        {hasGroupSections ? <FeedbackGroupLabel>모임 전체</FeedbackGroupLabel> : null}
        <FeedbackHighlightsSection highlights={document.highlights ?? []} />
        <FeedbackGroupSection group={document.groupFeedback ?? null} />
        <FeedbackTrendSection
          trend={document.trend ?? null}
          followUpQuestions={document.followUpQuestions ?? []}
        />
        {hasGroupSections && !printMode ? <FeedbackGroupLabel>멤버별 피드백</FeedbackGroupLabel> : null}
      </div>
  );
  const contents = (
    <>
      {!printMode && document.participants.length > 0 && (
        <div className="nr-participants">
          <div role="group" aria-label="피드백 읽기 범위">
            {document.participants.map((person, index) => (
              <button
                type="button"
                key={person.number}
                aria-pressed={selected === person.number}
                onClick={() => select(person.number)}
              >
                <ReaderPortrait index={index} />
                {person.name}
                {document.participants.some(other => other.number !== person.number && other.name === person.name)
                  && <small>참여자 {person.number}</small>}
              </button>
            ))}
            <button type="button" className="nr-all-readers" aria-pressed={selected === null} onClick={() => select(null)}>
              모임 전체
            </button>
          </div>
          <p className="rm-sr-only">
            {reviewing ? "이름을 누르면 해당 참여자의 피드백을 검토할 수 있어요." : "개인별 피드백은 이름을 눌러 읽어요. 인쇄에는 전체 문서가 담겨요."}
          </p>
        </div>
      )}
      {!printMode && !reviewing && renderLinks((number) => {
        select(number);
        requestAnimationFrame(() => {
          const section = window.document.getElementById(feedbackParticipantAnchor({ number }));
          section?.focus({ preventScroll: true });
          section?.scrollIntoView({ block: "start" });
        });
      })}
      {printMode ? opening : overview}
      <ParticipantSections
        selected={selected}
        participants={document.participants}
        showTimestamps={document.templateVersion === 2}
        printMode={printMode}
      />
      {printMode && overview}
    </>
  );

  return (
    <main data-reviewing={reviewing} className={`rm-feedback-document-page${printMode ? " rm-feedback-document-page--print" : ""}`}>
      {showHeaderActions && <PrintOnFirstRender />}
      <FeedbackDocumentStyles />
      <section className="page-header-compact">
        <div className="container">
          <div className="row-between" style={{ alignItems: "flex-end", gap: 18, flexWrap: "wrap" }}>
            <div className="rm-feedback-document-heading">
              {reviewing ? (
                <p className="eyebrow">{clubName ? clubName + " · " : ""}호스트</p>
              ) : (
                <p className="eyebrow rm-feedback-document-kicker" style={{ margin: 0 }}>
                  <FeedbackReturnLink returnTarget={returnTarget} className="rm-feedback-document-return-action" />
                  {shouldShowFeedbackReturnLink(returnTarget) ? (
                    <span className="rm-feedback-document-kicker__divider">·</span>
                  ) : null}
                  <span>{presentation === "hostPreview" ? "피드백 문서 · 호스트 미리보기" : "피드백 문서"}</span>
                </p>
              )}
              <h1 className="h1 editorial" style={{ margin: "6px 0 6px" }}>
                {reviewing ? "AI 피드백 검토" : "AI 피드백"}
                <span className="nr-document-title">{document.title}</span>
              </h1>
              {reviewing && (
                <div className="nr-preview-book">
                  <h2>{document.bookTitle}</h2>
                  <span>{document.sessionNumber}회</span>
                </div>
              )}
              <div className="rm-feedback-document-meta-row">
                <div className="rm-feedback-document-meta-copy">
                  {!reviewing && (
                    <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
                      {document.sessionNumber}번째 모임 / <span>{subtitle}</span>
                    </p>
                  )}
                  {presentation === "hostPreview" ? (
                    <p className="tiny mono" style={{ color: "var(--text-3)", margin: "8px 0 0" }}>
                      운영 확인본 · 이 미리보기 경로는 멤버에게 공개되지 않습니다.
                    </p>
                  ) : (
                    <div className="nr-letter-access">
                      <p className="tiny mono"><ReaderIcon name="lock" size={14} /> {clubName && clubName + " "}정식 멤버 전용</p>
                      {!allowDownload && (
                        <Link
                          className="nr-print-entry"
                          to={printMode ? feedbackHref : appFeedbackHref(document.sessionId, true)}
                          state={returnState}
                        >
                          {printMode ? "개인별로 읽기" : "인쇄용 미리보기"} <ReaderIcon name="next" size={16} />
                        </Link>
                      )}
                    </div>
                  )}
                  {printMode && presentation === "member" && (
                    <details className="nr-print-guide">
                      <summary><strong>전체 문서 미리보기</strong> <span>인쇄 안내와 목차</span></summary>
                      <p>브라우저 메뉴에서 ‘인쇄’를 열고 PDF 저장을 선택하세요. 모든 참여자의 피드백과 대화 근거가 포함돼요.</p>
                      {document.participants.length > 0 && (
                        <nav className="nr-print-readers" id="feedback-readers" tabIndex={-1} aria-label="참여자별 바로 가기">
                          <span>참여자</span>
                          {document.participants.map(person => (
                            <a key={person.number} href={"#" + feedbackParticipantAnchor(person)}>
                              {person.name}
                              {document.participants.some(other => other.number !== person.number && other.name === person.name)
                                && <small>참여자 {person.number}</small>}
                            </a>
                          ))}
                        </nav>
                      )}
                    </details>
                  )}
                </div>
                {!printMode && allowDownload ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm rm-feedback-document-pdf-action"
                    onClick={printFeedbackDocument}
                  >
                    PDF로 저장
                  </button>
                ) : null}
              </div>
            </div>
            {showHeaderActions ? (
              <div
                className="row rm-feedback-document-actions rm-feedback-document-header-actions"
                style={{ gap: 8, flexWrap: "wrap" }}
              >
                {printMode ? (
                  <>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={printFeedbackDocument}>
                      인쇄
                    </button>
                    <Link className="btn btn-quiet btn-sm" to={feedbackHref} state={returnState}>
                      문서로 돌아가기
                    </Link>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section style={{ padding: "32px 0 84px" }}>
        <div className="container">
          <div className="stack nr-document-body" style={{ "--stack": printMode ? "40px" : "16px", maxWidth: 920, margin: "0 auto" } as CSSProperties}>
            {reviewing ? (
              <>
                <details className="nr-host-review-document" open>
                  <summary>
                    <ReaderIcon name="talk" size={20} />
                    피드백 원문과 대화 근거
                    <ReaderIcon name="more" size={17} />
                  </summary>
                  {contents}
                </details>
                <HostReviewReturn document={document} returnTarget={returnTarget} />
              </>
            ) : contents}
            {!reviewing && (
              <FeedbackAfterword document={document} returnTarget={returnTarget} printMode={printMode} />
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function HostReviewReturn({ document, returnTarget }: Required<Pick<FeedbackDocumentPageProps, "document" | "returnTarget">>) {
  const closing = "/app/host/sessions/" + encodeURIComponent(document.sessionId) + "/closing";
  const fromClosing = returnTarget.href.replace(/^\/clubs\/[^/]+/, "") === closing;
  return (
    <nav className="nr-review-route" aria-label="검토를 마치고">
      <Link to={closing} state={fromClosing ? returnTarget.state : undefined}>
        <ReaderIcon name="previous" size={20} /> 마감 검토로
      </Link>
      <time dateTime={document.date}>{document.date.replaceAll("-", ".")}</time>
      {!fromClosing && <FeedbackReturnLink returnTarget={returnTarget} className="rm-feedback-document-return-action" />}
    </nav>
  );
}

function FeedbackAfterword({ document, returnTarget, printMode }: Required<Omit<FeedbackDocumentPageProps, "presentation" | "renderLinks">>) {
  const record = `/app/sessions/${encodeURIComponent(document.sessionId)}`;
  return (
    <footer className="nr-feedback-afterword">
      <nav aria-label="피드백을 읽고 나서">
        <Link to={record} state={returnTarget.href === record ? returnTarget.state : undefined}>
          <ReaderIcon name="previous" size={20} />
          {document.bookTitle} 기록으로
        </Link>
        <Link to={archiveReportReturnTarget.href}>
          피드백 목록 <ReaderIcon name="next" size={20} />
        </Link>
        {!feedbackDocumentPdfDownloadsEnabled && (
          <Link to={appFeedbackHref(document.sessionId, !printMode)} state={readmatesReturnState(returnTarget)}>
            {printMode ? "개인별 피드백으로" : "전체 문서 미리보기"}
          </Link>
        )}
      </nav>
      <p>AI가 정리한 대화는 참여자가 기억하는 내용과 다를 수 있어요.</p>
    </footer>
  );
}

function shouldShowFeedbackReturnLink(returnTarget: ReadmatesReturnTarget) {
  return !(returnTarget.href === "/app/me" && returnTarget.label === "내 공간으로 돌아가기");
}

function returnLinkAriaLabel(label: string) {
  if (!label) {
    return "돌아가기";
  }

  return label.includes("돌아가기") ? label : `${label} 돌아가기`;
}

function feedbackBackLabel(returnTarget: ReadmatesReturnTarget) {
  if (returnTarget.label === "지난 모임 회고") {
    return "회고";
  }

  if (returnTarget.href === "/app/me") {
    return "내 공간";
  }

  if (returnTarget.href === "/app/me/reflections") return "대화의 변화";

  if (returnTarget.href.startsWith("/app/sessions/")) {
    return "모임";
  }

  if (returnTarget.href.startsWith("/app/archive")) {
    return "모임 기록";
  }

  return "이전 화면";
}

function FeedbackReturnLink({ returnTarget, className }: { returnTarget: ReadmatesReturnTarget; className: string }) {
  if (!shouldShowFeedbackReturnLink(returnTarget)) {
    return null;
  }

  const state = returnTarget.reflectionRounds
    ? { reflectionRounds: returnTarget.reflectionRounds }
    : returnTarget.state;
  return (
    <Link className={className} to={returnTarget.href} state={state} aria-label={returnLinkAriaLabel(returnTarget.label)}>
      ← {feedbackBackLabel(returnTarget)}
    </Link>
  );
}

function PrintOnFirstRender() {
  const hasPrinted = useRef(false);

  useEffect(() => {
    if (hasPrinted.current || typeof globalThis.print !== "function") {
      return;
    }

    hasPrinted.current = true;
    printFeedbackDocument();
  }, []);

  return null;
}

function printFeedbackDocument() {
  if (typeof globalThis.print === "function") globalThis.print();
}

export function FeedbackDocumentUnavailablePage({
  reason,
  onRetry,
  printMode = false,
  returnTarget = archiveReportReturnTarget,
  presentation = "member",
}: FeedbackDocumentUnavailablePageProps) {
  const hostPreviewCopy = reason === "invalid"
    ? {
        eyebrow: "호스트 미리보기",
        title: "저장된 피드백 문서를 열 수 없어요.",
        body: "기록 편집에서 문서 형식을 확인한 뒤 다시 반영해 주세요.",
        rule: "수정한 문서를 멤버에게 안내하기 전에 미리보기로 확인해 주세요.",
      }
    : reason === "forbidden"
    ? {
        eyebrow: "호스트 미리보기",
        title: "이 피드백 문서를 미리볼 권한이 없습니다.",
        body: "현재 클럽의 호스트 권한과 문서 범위를 확인해 주세요.",
        rule: "호스트 전용 미리보기는 현재 클럽의 호스트만 열 수 있습니다.",
      }
    : {
        eyebrow: "호스트 미리보기",
        title: "아직 미리볼 피드백 문서가 없습니다.",
        body: "피드백 문서를 저장하면 이 호스트 전용 경로에서 먼저 확인할 수 있습니다.",
        rule: "미발행 문서는 멤버 화면에 노출되지 않으며, 호스트가 먼저 검토할 수 있습니다.",
      };
  const memberCopy = feedbackUnavailableCopy(reason);
  const copy = presentation === "hostPreview" ? hostPreviewCopy : memberCopy;

  return (
    <main className={`rm-feedback-document-page${printMode ? " rm-feedback-document-page--print" : ""}`}>
      <FeedbackDocumentStyles />
      <section className="page-header-compact">
        <div className="container">
          <div
            className="rm-feedback-locked-document stack"
            style={{ "--stack": "14px", maxWidth: 720 } as CSSProperties}
          >
            <p className="eyebrow" style={{ margin: 0 }}>
              {copy.eyebrow}
            </p>
            <h1 className="h1 editorial" style={{ margin: 0 }}>
              {copy.title}
            </h1>
            <p className="body" style={{ color: "var(--text-2)", margin: 0, maxWidth: 560 }}>
              {copy.body}
            </p>
            <div
              className={reason === "forbidden" ? "rm-locked-state" : "rm-empty-state"}
              role="note"
              style={{ padding: "18px 20px" }}
            >
              <div className="eyebrow">{reason === "invalid" ? "문서 확인" : "열람 규칙"}</div>
              <p className="small" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
                {presentation === "hostPreview"
                  ? hostPreviewCopy.rule
                  : reason === "invalid"
                    ? "이 화면에서는 형식을 확인할 수 없는 문서의 본문을 표시하지 않아요."
                  : reason === "forbidden"
                    ? "정식 멤버로 확인된 계정만 문서 본문을 열람할 수 있습니다."
                    : "문서가 등록되지 않은 회차는 본문을 표시하지 않습니다."}
              </p>
            </div>
            <div className="row rm-feedback-document-actions" style={{ gap: 8, flexWrap: "wrap" }}>
              {reason === "invalid" && onRetry && !printMode && (
                <button className="btn btn-primary" type="button" onClick={onRetry}>다시 불러오기</button>
              )}
              <FeedbackReturnLink
                returnTarget={returnTarget}
                className="btn btn-ghost rm-feedback-document-return-action"
              />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function DocumentMeta({ document }: { document: FeedbackDocumentView }) {
  if (document.metadata.length === 0) {
    return null;
  }

  return (
    <section className="surface rm-feedback-document-meta" style={{ padding: 24 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 16,
        }}
      >
        {document.metadata.map((item) => (
          <div key={`${item.label}-${item.value}`}>
            <div className="eyebrow">{item.label}</div>
            <div className="body" style={{ fontSize: 14, marginTop: 4 }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LeadSentence({text, illustrated}:{text:string; illustrated:boolean}) {
  const first = text.match(/^.{1,86}?[.!?。](?=\s|$)/u)?.[0];
  if (!first) return text;
  return (
    <>
      <strong>{first}{illustrated && <ReaderPortrait className="nr-finding-art is-highlighted" index={9} />}</strong>
      {text.slice(first.length)}
    </>
  );
}

function ObserverNotes({ notes, overview, illustrated }: {
  notes: string[];
  overview: NonNullable<FeedbackDocumentView["overview"]>;
  illustrated: boolean;
}) {
  if (notes.length === 0 && overview.length === 0) {
    return null;
  }

  return (
    <section id={feedbackSectionIds.summary} className="surface-quiet rm-feedback-observer-notes" style={{ padding: 26 }}>
      <div className="eyebrow" style={{ marginBottom: 14 }}>
        {notes.length ? "관찰 메모" : "모임 요약"}
      </div>
      <FeedbackOverviewFields items={overview} />
      <div className="stack" style={{ "--stack": "12px" } as CSSProperties}>
        {notes.map((note,index) => (
          <p key={note} className="body editorial" style={{ fontSize: 16, lineHeight: 1.65, margin: 0 }}>
            {index === 0 ? <LeadSentence text={note} illustrated={illustrated} /> : note}
          </p>
        ))}
      </div>
    </section>
  );
}

function ParticipantSections({
  selected,
  participants,
  showTimestamps,
  printMode,
}: {
  printMode: boolean;
  selected: number | null;
  participants: FeedbackDocumentView["participants"];
  showTimestamps: boolean;
}) {
  return (
    <div className="stack" style={{ "--stack": "32px" } as CSSProperties}>
      {participants.map((participant, index) => (
        <section
          key={`${participant.number}-${participant.name}`}
          data-excluded={selected !== null && selected !== participant.number}
          id={feedbackParticipantAnchor(participant)}
          tabIndex={-1}
          className="surface rm-feedback-participant-document"
          style={{ padding: 30 }}
        >
          <div className="row-between nr-voice" style={{ alignItems: "flex-start", gap: 18, flexWrap: "wrap" }}>
            <ReaderPortrait className={selected === participant.number ? "nr-voice-art is-highlighted" : "nr-voice-art"} index={index} />
            <div className="nr-speaker">
              <h2 className="h3 editorial" style={{ margin: "6px 0 0" }}>
                {participant.name}
              </h2>
              <p className="small nr-observation" style={{ color: "var(--text-2)", margin: "8px 0 0" }}>
                {participant.role}
              </p>
            </div>
            <ParticipantBadges badges={participant.badges ?? []} />
          </div>

          <div className="nr-speaking-style">
            {participant.style.map((text, i) => <p key={i}>{text}</p>)}
          </div>
          <ConversationEvidence
            key={selected === participant.number ? "selected" : "all"}
            participant={participant}
            showTimestamps={showTimestamps}
            collapsible={!printMode && selected === participant.number}
          />
          <ParticipantJourney participant={participant} />
          <ProblemBlocks problems={participant.problems} />
          <ActionItems items={participant.actionItems} />
          {printMode && participants.length > 1 && (
            <a className="nr-return-to-readers" href="#feedback-readers">
              <ReaderIcon name="previous" size={18} /> 참여자 목록으로
            </a>
          )}
        </section>
      ))}
    </div>
  );
}

function ConversationEvidence({ participant, showTimestamps, collapsible }: {
  participant: FeedbackDocumentView["participants"][number];
  showTimestamps: boolean;
  collapsible: boolean;
}) {
  const [open, setOpen] = useState(false);
  const quote = participant.revealingQuote;
  const hasQuote = Boolean(quote.quote || quote.context || quote.note);
  if (!hasQuote && !participant.contributions.length && !participant.sessionQuotes?.length) return null;
  const id = feedbackParticipantAnchor(participant) + "-evidence";
  return (
    <div className="nr-conversation">
      {collapsible && (
        <button type="button" aria-controls={id} aria-expanded={open}
          onClick={(event) => {
            if (open) event.currentTarget.focus({ preventScroll: true });
            setOpen(!open);
          }}>
          <ReaderIcon name="talk" size={20} />
          대화 근거 {open ? "접기" : "보기"}
          <ReaderIcon name="more" size={16} />
        </button>
      )}
      <div id={id} data-excluded={collapsible && !open}>
        {hasQuote && <QuoteBlock quote={quote} />}
        {showTimestamps ? <ContributionSection items={participant.contributions} />
          : <BulletSection title="대화에 보탠 이야기" items={participant.contributions} />}
        <ParticipantSessionQuotes quotes={participant.sessionQuotes ?? []} />
      </div>
    </div>
  );
}

function BulletSection({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="surface-quiet" style={{ padding: 18 }}>
      <div className="eyebrow" style={{ marginBottom: 10 }}>
        {title}
      </div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {items.map((item) => (
          <li key={item} className="small" style={{ color: "var(--text-2)", marginTop: 6 }}>
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContributionSection({ items }: { items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  const entries = items.map((item) => splitTrailingTimestamp(item));
  if (entries.every((entry) => entry.time === null)) {
    return <BulletSection title="대화에 보탠 이야기" items={items} />;
  }

  return (
    <section className="surface-quiet" style={{ padding: 18 }}>
      <div className="eyebrow" style={{ marginBottom: 4 }}>
        대화에 보탠 이야기
      </div>
      <ul className="rm-feedback-contributions">
        {entries.map((entry) => (
          <li key={`${entry.time ?? ""}-${entry.text}`} className={`small${entry.time ? "" : " no-time"}`}>
            {entry.time ? <span className="tiny mono rm-feedback-time">{entry.time}</span> : null}
            <span>{entry.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProblemBlocks({ problems }: { problems: FeedbackDocumentView["participants"][number]["problems"] }) {
  if (problems.length === 0) {
    return null;
  }

  return (
    <section style={{ marginTop: 28 }}>
      <h3 className="nr-feedback-section-title">한 번 더 생각해 볼 점</h3>
      <div className="stack" style={{ "--stack": "14px" } as CSSProperties}>
        {problems.map((problem) => (
          <article key={problem.title} className="surface-quiet" style={{ padding: 20 }}>
            <h4 className="body editorial" style={{ fontSize: 17, margin: 0 }}>
              {problem.title}
            </h4>
            <dl className="rm-feedback-problem-fields" style={{ margin: "16px 0 0" }}>
              <ProblemField label="핵심" value={problem.core} />
              <ProblemField label="근거" value={problem.evidence} />
              <ProblemField label="해석" value={problem.interpretation} />
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

function ProblemField({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="eyebrow">{label}</dt>
      <dd className="small" style={{ color: "var(--text-2)", margin: 0, lineHeight: 1.6 }}>
        {value}
      </dd>
    </>
  );
}

function ActionItems({ items }: { items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section style={{ marginTop: 28 }}>
      <h3 className="nr-feedback-section-title">다음 모임에서 해 볼 일</h3>
      <div className="stack" style={{ "--stack": "8px" } as CSSProperties}>
        {items.map((item) => (
          <div key={item} className="row" style={{ alignItems: "flex-start", gap: 10 }}>
            <ReaderIcon name="next" size={20} />
            <p className="small" style={{ color: "var(--text-2)", margin: 0, lineHeight: 1.6 }}>
              {item}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function QuoteBlock({ quote }: { quote: FeedbackDocumentView["participants"][number]["revealingQuote"] }) {
  return (
    <figure className="nr-evidence">
      {quote.quote && (
        <blockquote>
          <p className="editorial">{quote.quote}</p>
        </blockquote>
      )}
      {(quote.context || quote.note) && (
        <figcaption>
          {quote.context && <p className="tiny mono">{quote.context}</p>}
          {quote.note && <p className="small"><strong>해석</strong> {quote.note}</p>}
        </figcaption>
      )}
    </figure>
  );
}

function FeedbackDocumentStyles() {
  return (
    <style>{`
      ${feedbackDocumentV2Styles}

      .rm-feedback-problem-fields {
        display: grid;
        grid-template-columns: minmax(34px, max-content) minmax(0, 1fr);
        gap: 10px 22px;
      }

      .rm-feedback-problem-fields dt,
      .rm-feedback-problem-fields dd {
        align-self: center;
      }

      .rm-feedback-document-meta {
        border-top: 3px solid var(--text);
      }

      .rm-feedback-document-heading {
        flex: 1 1 100%;
        min-width: 0;
      }

      .rm-feedback-document-kicker {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .rm-feedback-document-page .rm-feedback-document-return-action {
        display: inline-flex;
        align-items: center;
        min-height: 24px;
        color: var(--text-2);
        font-family: var(--f-sans);
        font-size: 14px;
        font-weight: 600;
        letter-spacing: 0;
        line-height: 1.35;
        text-decoration: none;
        text-transform: none;
        transition:
          color var(--motion-fast) var(--ease-standard-refined),
          background var(--motion-fast) var(--ease-standard-refined);
      }

      .rm-feedback-document-page .rm-feedback-document-return-action:hover {
        color: var(--text);
      }

      .rm-feedback-document-kicker__divider {
        color: var(--text-3);
      }

      .rm-feedback-document-meta-row {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: nowrap;
        justify-content: space-between;
        max-width: 100%;
        width: 100%;
      }

      .rm-feedback-document-meta-copy {
        flex: 1 1 auto;
        min-width: 0;
      }

      .rm-feedback-document-page .rm-feedback-document-pdf-action {
        flex: 0 0 auto;
        margin-left: auto;
        white-space: nowrap;
        word-break: keep-all;
        overflow-wrap: normal;
      }

      .rm-feedback-document-header-actions {
        margin-left: auto;
        justify-content: flex-end;
      }

      .rm-feedback-observer-notes,
      .rm-feedback-participant-document {
        border-radius: var(--r-2);
      }

      .rm-feedback-participant-document {
        position: relative;
      }

      .rm-feedback-participant-document::before {
        content: "";
        position: absolute;
        top: 18px;
        bottom: 18px;
        left: 0;
        width: 3px;
        background: var(--line-strong);
      }

      .rm-feedback-locked-document {
        padding: 26px 0;
        border-top: 3px solid var(--text);
        border-bottom: 1px solid var(--line);
      }

      @media (max-width: 560px) {
        .rm-feedback-problem-fields {
          grid-template-columns: 34px minmax(0, 1fr);
          gap: 8px 14px;
        }

        .rm-feedback-problem-fields dt,
        .rm-feedback-problem-fields dd {
          align-self: start;
        }
      }

      @media (max-width: 768px) {
        .rm-feedback-document-kicker {
          display: none;
        }

        .rm-feedback-document-meta-row {
          gap: 10px;
        }

        .rm-feedback-document-page .rm-feedback-document-return-action {
          display: none;
        }

        .rm-feedback-document-kicker__divider {
          display: none;
        }

        .rm-feedback-document-page .rm-feedback-document-pdf-action {
          min-height: 38px;
          height: 38px;
          padding-right: 12px;
          padding-left: 12px;
        }
      }

      @page {
        size: A4;
        margin: 15mm 16mm 18mm;
      }

      @media print {
        html,
        body {
          background: var(--bg) !important;
          color: var(--text) !important;
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }

        .nr-finding-art,
        .nr-print-entry,
        .nr-print-guide,
        .nr-print-readers,
        .nr-feedback-afterword,
        .nr-document-info > summary,
        .nr-document-info > p,
        .rm-feedback-document-page .rm-feedback-participant-document::before,
        .club-switcher,
        .nr-participants,
        .nr-conversation > button,
        .nr-voice-art,
        .rm-feedback-jump,
        .rm-feedback-document-return-action,
        .rm-feedback-document-kicker__divider,
        .topnav,
        .public-footer,
        .m-hdr,
        .m-tabbar,
        .rm-feedback-document-pdf-action,
        .rm-feedback-document-actions {
          display: none !important;
        }

        .nr-document-info::details-content {
          content-visibility: visible;
          display: block;
        }

        .app-shell,
        .app-content {
          min-height: auto !important;
          background: var(--bg) !important;
        }

        .app-content {
          padding-bottom: 0 !important;
        }

        .rm-feedback-document-page {
          background: var(--bg) !important;
          color: var(--text) !important;
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }

        .rm-feedback-document-page .page-header-compact {
          padding: 28px 0 20px !important;
        }

        .rm-feedback-document-page .container {
          max-width: 920px !important;
          margin-left: auto !important;
          margin-right: auto !important;
          padding-left: 0 !important;
          padding-right: 0 !important;
        }

        .rm-feedback-document-page > section:last-child {
          padding: 16px 0 0 !important;
        }

        .rm-feedback-document-page .surface,
        .rm-feedback-document-page .surface-quiet,
        .rm-feedback-document-page .badge {
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }

        .rm-feedback-document-page .surface,
        .rm-feedback-document-page .surface-quiet {
          box-decoration-break: clone;
          -webkit-box-decoration-break: clone;
        }

        .rm-feedback-document-page .rm-feedback-participant-document {
          break-before: page;
          padding: 0 !important;
          border: 0;
          margin-top: 0 !important;
          box-shadow: none;
        }
        .rm-feedback-document-page .rm-feedback-participant-document:first-child {
          break-before: auto;
        }
        .rm-feedback-document-page .nr-document-body.stack {
          display: flex;
          flex-direction: column;
          gap: 0;
        }
        .rm-feedback-document-page .nr-document-body > .nr-feedback-overview {
          order: 1;
          break-inside: avoid;
          border-top: 2px solid var(--text);
          padding-top: 12pt;
        }
        .rm-feedback-document-page .nr-feedback-overview:empty,
        .nr-feedback-overview > .rm-feedback-group-label:last-child { display: none; }
        .nr-feedback-overview:has(.rm-feedback-section) { break-inside: auto !important; }
        .rm-feedback-document-page .nr-voice {
          display: block;
          border-top: 2px solid var(--text);
          padding-top: 10pt;
        }
        .rm-feedback-document-page .nr-speaker h2 { font-size: 15pt; }
        .rm-feedback-document-page .nr-speaker .nr-observation {
          color: var(--text) !important;
          font-weight: 700;
          font-size: 13pt;
          line-height: 1.5;
        }
        .rm-feedback-document-page :is(h1,h2,h3,h4,p,li,dt,dd,.body,.small,.tiny) {
          overflow-wrap: anywhere;
        }
        .rm-feedback-document-page :is(.rm-feedback-document-heading, .nr-speaker, .rm-feedback-grid > *) {
          min-width: 0;
        }
        .rm-feedback-document-page .nr-document-body .rm-feedback-participant-document blockquote p.editorial {
          font-size: 13pt !important;
          line-height: 1.5 !important;
        }
        .rm-feedback-document-page .rm-feedback-section > header,
        .rm-feedback-document-page .nr-feedback-section-title { break-after: avoid; }
        .rm-feedback-document-page .rm-feedback-section > header,
        .rm-feedback-document-page .rm-feedback-overview-row,
        .rm-feedback-document-page .nr-feedback-section-title + .stack > .row { break-inside: avoid; }
        .rm-feedback-document-page p { orphans: 3; widows: 3; }
        .rm-feedback-document-page .rm-feedback-participant-document article {
          padding: 14px !important;
        }
        .rm-feedback-document-page .rm-feedback-participant-document .eyebrow {
          break-after: avoid;
        }
        .rm-feedback-document-page .stack { display: block; }
        .rm-feedback-document-page .stack > * + * { margin-top: 14pt; }
        .rm-feedback-document-page :is(h1,h2,h3,h4,.eyebrow) { break-after: avoid; }
        .rm-feedback-document-page .rm-feedback-document-meta { break-inside: avoid; }
        .rm-feedback-document-page .nr-feedback-section-title { margin: 12pt 0 5pt; font-size: 13pt; }
        .rm-feedback-document-page .rm-feedback-grid { grid-template-columns: minmax(0,1fr); }
        .rm-feedback-document-page li,
        .rm-feedback-document-page article,
        .rm-feedback-document-page blockquote {
          break-inside: avoid;
        }
      }
    `}</style>
  );
}
