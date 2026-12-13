import { ReaderIcon } from "@readmates/design-system";
import { type CSSProperties } from "react";
import { Link, PlainMemberHomeLink, type MemberHomeLinkComponent } from "@/features/member-home/ui/member-home-link";
import type { CurrentSessionReadPageData } from "@/shared/model/current-session-read-view";
import type { ReadingPace, ReadingPaceTier } from "@/shared/model/reading-pace";
import { safeExternalHttpsUrl } from "@/shared/security/safe-external-url";
import { BookCover } from "@/shared/ui/book-cover";
import { displayText, formatDateLabel, formatDeadlineLabel, rsvpLabel } from "@/shared/ui/readmates-display";
import { SessionTimingIdentity } from "@/shared/ui/session-identity";

type CurrentSession = NonNullable<CurrentSessionReadPageData["currentSession"]>;

export type MobileIconName = "archive" | "arrow-right" | "arrow-up-right" | "book" | "check" | "chevron-right" | "host" | "link" | "notes" | "sparkle";

const PACE_ACCENT: Record<ReadingPaceTier, string> = {
  COMPLETED: "var(--ok)",
  ON_TRACK: "var(--ok)",
  AMPLE: "var(--accent)",
  TIGHT: "var(--accent)",
  URGENT: "var(--warn)",
};

export function MemberHomeNextActionPace({ pace }: { pace: ReadingPace | null }) {
  if (!pace) {
    return null;
  }

  const accent = PACE_ACCENT[pace.tier];

  return (
    <div className="m-row" style={{ gap: 8, marginTop: 8, alignItems: "baseline" }}>
      <span
        className="tiny"
        aria-label={`읽기 페이스: ${pace.label}`}
        style={{
          flexShrink: 0,
          padding: "2px 8px",
          borderRadius: 999,
          fontWeight: 600,
          color: accent,
          background: "var(--surface-quiet, var(--bg-sub))",
          border: `1px solid ${accent}`,
        }}
      >
        {pace.label}
      </span>
      <span className="small" style={{ color: "var(--text-3)" }}>
        {pace.message}
      </span>
    </div>
  );
}

function activeAttendees(session: CurrentSession) {
  return session.attendees.filter((attendee) => (attendee.participationStatus ?? "ACTIVE") === "ACTIVE");
}

function mobilePrepStepsFor(session: CurrentSession, canViewPersonalState: boolean) {
  if (!canViewPersonalState) {
    return [
      { id: "rsvp", label: "참석", done: false, hint: "멤버 전용" },
      { id: "read", label: "읽기", done: false, hint: "멤버 전용" },
      { id: "q", label: "질문", done: false, hint: "멤버 전용" },
      { id: "feedback", label: "피드백", done: false, hint: "멤버 전용" },
    ];
  }

  return [
    {
      id: "rsvp",
      label: "참석",
      done: session.myRsvpStatus !== "NO_RESPONSE",
      hint: rsvpLabel(session.myRsvpStatus),
    },
    {
      id: "read",
      label: "읽기",
      done: session.myCheckin !== null,
      hint: `${session.myCheckin?.readingProgress ?? 0}%`,
    },
    {
      id: "q",
      label: "질문",
      done: session.myQuestions.length > 0,
      hint: `${session.myQuestions.length}/5`,
    },
    {
      id: "feedback",
      label: "피드백",
      done: false,
      hint: "모임 후",
    },
  ];
}

export function MobileIcon({ name, size = 18, style }: { name: MobileIconName; size?: number; style?: CSSProperties }) {
  const icons = { archive: "library", "arrow-right": "next", "arrow-up-right": "external", book: "book", check: "tick", "chevron-right": "next", host: "calendar", link: "external", notes: "underline", sparkle: "star" } as const;
  return <ReaderIcon name={icons[name]} size={size} style={style} />;
}

export function MobileCurrentSessionCard({
  session,
  isHost,
  isViewer = false,
  canWrite = true,
  canViewPersonalState = true,
  LinkComponent = PlainMemberHomeLink,
}: {
  session: CurrentSession | null;
  isHost: boolean;
  isViewer?: boolean;
  canWrite?: boolean;
  canViewPersonalState?: boolean;
  LinkComponent?: MemberHomeLinkComponent;
}) {
  if (!session) {
    return (
      <article className="m-card rm-member-session-card rm-member-session-card--empty">
        <div className="eyebrow">다음 모임</div>
        <h2 className="h3 editorial" style={{ margin: "8px 0 6px" }}>
          아직 열린 모임이 없습니다
        </h2>
        <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
          호스트가 다음 모임을 등록하면 참석 의사와 질문 작성이 열립니다.
        </p>
        {isHost ? (
          <Link
            to="/app/host/sessions/new"
            className="btn btn-primary"
            style={{ marginTop: 16, width: "100%" }}
            LinkComponent={LinkComponent}
          >
            새 모임 만들기
          </Link>
        ) : null}
      </article>
    );
  }

  const bookTitle = displayText(session.bookTitle, "책 정보 준비 중");
  const bookAuthor = displayText(session.bookAuthor, "저자 미정");
  const dateLabel = formatDateLabel(session.date, "일정 미정");
  const deadlineLabel = formatDeadlineLabel(session.questionDeadlineAt, "마감 미정");
  const locationLabel = session.locationLabel ? displayText(session.locationLabel, "") : null;
  const meetingUrl = safeExternalHttpsUrl(session.meetingUrl);
  const attendees = activeAttendees(session);
  const attendance = {
    attended: attendees.filter((attendee) => attendee.rsvpStatus === "GOING").length,
    total: attendees.length,
  };

  return (
    <article className="m-card rm-member-session-card">
      <div className="rm-member-session-card__head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="rm-member-session-card__meta-line">
            <SessionTimingIdentity sessionNumber={session.sessionNumber} date={session.date} phaseLabel="이번 모임" />
          </div>
          <h2 className="h3 editorial rm-member-session-card__title">{bookTitle}</h2>
          <div className="tiny" style={{ color: "var(--text-2)" }}>
            {bookAuthor}
          </div>
          <div className="tiny rm-member-session-card__meta">
            {dateLabel} · {session.startTime} – {session.endTime}
          </div>
          {locationLabel ? (
            <div className="tiny" style={{ color: "var(--text-3)", marginTop: 2 }}>
              {locationLabel}
            </div>
          ) : null}
        </div>
        <BookCover title={bookTitle} author={bookAuthor} imageUrl={session.bookImageUrl} width={92} className="rm-member-session-card__cover" />
      </div>

      <div className="rm-member-session-card__body">
        <div className="rm-member-session-card__prep-heading">
          <div className="eyebrow">
            {canViewPersonalState ? "내 준비" : "준비 현황"}
          </div>
          <div className="tiny mono rm-member-session-card__deadline">
            질문 마감 {deadlineLabel}
          </div>
        </div>
        <div className="m-chips rm-member-session-card__prep">
          {mobilePrepStepsFor(session, canViewPersonalState).map((step) => (
            <span key={step.id} className={`m-chip${step.done ? " m-chip-done" : ""}`}>
              {step.done ? <MobileIcon name="check" size={11} /> : null}
              {step.label}
              <span style={{ color: "var(--text-3)", fontWeight: 400 }}> · {step.hint}</span>
            </span>
          ))}
        </div>
        <div className="small" style={{ color: "var(--text-3)", marginTop: 12 }}>
          참석 {attendance.attended}/{attendance.total}
          {canViewPersonalState ? ` · 현재 참석 의사 ${rsvpLabel(session.myRsvpStatus)}` : ""}
        </div>
        {isViewer ? (
          <div className="m-card-quiet" role="note" style={{ marginTop: 12 }}>
            <div className="eyebrow">둘러보기 멤버</div>
            <p className="small" style={{ color: "var(--text-2)", margin: "6px 0 0" }}>
              정식 멤버가 되면 참석 의사, 읽기 진행률, 질문 작성 기능이 열립니다.
            </p>
          </div>
        ) : null}
        <Link
          to="/app/session/current"
          className={`btn ${canWrite ? "btn-primary" : "btn-quiet"} rm-member-session-card__primary`}
          LinkComponent={LinkComponent}
        >
          모임 열기 <MobileIcon name="chevron-right" size={14} />
        </Link>
        {meetingUrl ? (
          <a className="rm-member-session-card__meeting" href={meetingUrl} target="_blank" rel="noreferrer">
            <span className="m-row" style={{ gap: 6 }}>
              <MobileIcon name="arrow-up-right" size={13} />
              모임 링크 열기
            </span>
            {session.meetingPasscode ? (
              <span className="tiny mono" style={{ color: "var(--text-3)" }}>
                · {session.meetingPasscode}
              </span>
            ) : null}
          </a>
        ) : null}
      </div>
    </article>
  );
}

export function MobileTodayActions({
  session,
  isViewer = false,
  canWrite = true,
  nextActionMessage,
  pace = null,
  LinkComponent = PlainMemberHomeLink,
}: {
  session: CurrentSession | null;
  isViewer?: boolean;
  canWrite?: boolean;
  nextActionMessage?: string;
  pace?: ReadingPace | null;
  LinkComponent?: MemberHomeLinkComponent;
}) {
  if (!session) {
    return (
      <section className="m-sec">
        <div className="m-eyebrow-row">
          <span className="eyebrow">오늘 할 일</span>
          <span className="tiny mono" style={{ color: "var(--text-3)" }}>
            0개
          </span>
        </div>
        <div className="m-card-quiet">
          <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
            현재 열려 있는 준비 항목이 없습니다.
          </p>
        </div>
      </section>
    );
  }

  const readingProgress = session.myCheckin?.readingProgress ?? 0;
  const meetingUrl = safeExternalHttpsUrl(session.meetingUrl);
  const meetingHref = meetingUrl ?? "/app/session/current";
  const meetingSub = session.meetingPasscode ?? session.locationLabel ?? "멤버 전용";

  if (isViewer || !canWrite) {
    return (
      <section className="m-sec">
        <div className="m-eyebrow-row">
          <span className="eyebrow">오늘 할 일</span>
          <span className="small" style={{ color: "var(--text-3)" }}>
            읽기 전용
          </span>
        </div>
        <div className="m-card-quiet" role="note" style={{ marginBottom: 10 }}>
          <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
            {nextActionMessage ?? "모임 기록은 읽을 수 있어요. 정식 멤버가 되면 참여 기능과 작성 기능이 열립니다."}
          </p>
        </div>
        <div className="m-action-grid">
          <MobileActionTile
            label="모임 읽기"
            sub="준비 화면 보기"
            href="/app/session/current"
            icon="01"
            LinkComponent={LinkComponent}
          />
          <MobileActionTile
            label="함께 읽기 보기"
            sub={`${session.board.questions.length}개 질문`}
            href="/app/session/current"
            icon="02"
            LinkComponent={LinkComponent}
          />
          <MobileActionTile
            label="모임 정보"
            sub={meetingSub}
            href={meetingHref}
            icon="03"
            external={Boolean(meetingUrl)}
            LinkComponent={LinkComponent}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="m-sec">
      <div className="m-eyebrow-row">
        <span className="eyebrow">오늘 할 일</span>
        <span className="tiny mono" style={{ color: "var(--text-3)" }}>
          3개
        </span>
      </div>
      {nextActionMessage ? (
        <div className="m-card-quiet" role="note" style={{ marginBottom: 10 }}>
          <p className="small" style={{ color: "var(--text-2)", margin: 0 }}>
            {nextActionMessage}
          </p>
          <MemberHomeNextActionPace pace={pace} />
        </div>
      ) : null}
      <div className="m-action-grid">
        <MobileActionTile
          label="참석 의사"
          sub={rsvpLabel(session.myRsvpStatus)}
          href="/app/session/current"
          icon="01"
          LinkComponent={LinkComponent}
        />
        <MobileActionTile
          label="읽기 진행률"
          sub={`${readingProgress}%`}
          href="/app/session/current"
          icon="02"
          LinkComponent={LinkComponent}
        />
        <MobileActionTile
          label="질문 쓰기"
          sub={`${session.myQuestions.length}/5 작성`}
          href="/app/session/current"
          icon="03"
          LinkComponent={LinkComponent}
        />
      </div>
    </section>
  );
}

function MobileActionTile({
  label,
  sub,
  href,
  icon,
  external = false,
  LinkComponent,
}: {
  label: string;
  sub: string;
  href: string;
  icon: string;
  external?: boolean;
  LinkComponent: MemberHomeLinkComponent;
}) {
  const content = (
    <>
      <span className="tiny mono" aria-hidden>
        {icon}
      </span>
      <span className="m-action-tile__text">
        <span className="small m-action-tile__label" style={{ display: "block", color: "var(--text)", fontWeight: 600 }}>
          {label}
        </span>
        <span className="small m-action-tile__sub" style={{ display: "block", color: "var(--text-3)", marginTop: 3 }}>
          {sub}
        </span>
      </span>
    </>
  );

  if (external) {
    return (
      <a className="m-action-tile" href={href} target="_blank" rel="noreferrer" aria-label={`${label} ${sub}`}>
        {content}
      </a>
    );
  }

  return (
    <Link className="m-action-tile" to={href} aria-label={`${label} ${sub}`} LinkComponent={LinkComponent}>
      {content}
    </Link>
  );
}
