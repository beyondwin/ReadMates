import type { LivingArchivePreviewModel } from "@/features/public/model/living-archive-preview-model";
import { formatDateLabel, getPublicSessionListItemDisplay } from "@/features/public/model/public-display-model";
import { publicRecordsHref, publicSessionHref } from "@/features/public/model/public-paths";
import { PublicEntryActions } from "@/features/public/ui/public-entry-actions";
import { Link } from "@/features/public/ui/public-link";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import "./living-archive-preview.css";

type LivingArchivePreviewPageProps = {
  model: LivingArchivePreviewModel;
  publicBasePath: string;
};

type LivingArchiveSession = LivingArchivePreviewModel["sessions"][number];

function folioNumber(value: number) {
  return String(value).padStart(2, "0");
}

function splitArchiveDate(value: string) {
  const [year = value, month = ""] = formatDateLabel(value).split(".");

  return { year, month };
}

function HistoricalSpine({
  publicBasePath,
  session,
}: {
  publicBasePath: string;
  session: LivingArchiveSession;
}) {
  const display = getPublicSessionListItemDisplay(session);
  return (
    <li className="lap-spine" data-testid="archive-spine">
      <Link
        className="lap-spine__link"
        to={publicSessionHref(session, publicBasePath)}
        aria-label={`공개 기록 ${session.sessionNumber}: ${display.title}`}
      >
        <span className="lap-spine__folio">{folioNumber(session.sessionNumber)}</span>
        <span className="lap-spine__title">{display.title}</span>
      </Link>
    </li>
  );
}

function ReaderTraces({ traces }: { traces: LivingArchivePreviewModel["readerTraces"] }) {
  if (traces.length === 0) {
    return null;
  }

  return (
    <ol className="lap-reader-traces" aria-label="최근 공개 기록에 남은 독자 문장">
      {traces.map((trace) => (
        <li
          className={`lap-reader-trace lap-reader-trace--${trace.index + 1}`}
          data-testid="reader-trace"
          key={trace.id}
        >
          <span className="lap-reader-trace__portrait">
            <span role="img" aria-label={`${trace.authorName} 초상`}><AvatarChip avatarKey={trace.avatarKey} name={trace.authorName} size={44} /></span>
          </span>
          <span className="lap-reader-trace__copy">
            <strong>{trace.authorName}</strong>
            <span>{trace.text}</span>
          </span>
          <span className="lap-reader-trace__line" aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

function FeaturedVolume({
  model,
  publicBasePath,
}: {
  model: LivingArchivePreviewModel;
  publicBasePath: string;
}) {
  const session = model.latest;

  if (!session) {
    return null;
  }

  const display = getPublicSessionListItemDisplay(session);
  const date = splitArchiveDate(session.date);
  const featuredTrace = model.latestDetail ? model.readerTraces[0] ?? null : null;

  return (
    <li className="lap-featured-volume" data-testid="archive-spine">
      <Link
        className="lap-featured-volume__link"
        to={publicSessionHref(session, publicBasePath)}
        aria-label={`최근 대화 펼치기: ${display.title}`}
      >
        <span className="lap-featured-volume__cover">
          <span className="lap-featured-volume__number">{folioNumber(session.sessionNumber)}</span>
          <span className="lap-featured-volume__date">
            {date.year}<br />{date.month}
          </span>
          <span className="lap-featured-volume__title">{display.title}</span>
          <span className="lap-featured-volume__press-mark" aria-hidden="true" />
        </span>
        <div className="lap-featured-volume__page">
          {featuredTrace ? (
            <div className="lap-featured-volume__quotation">
              <span className="lap-featured-volume__quote-mark" aria-hidden="true">“</span>
              <blockquote className="lap-featured-volume__excerpt">{featuredTrace.text}</blockquote>
              <cite className="lap-featured-volume__author">— {featuredTrace.authorName}</cite>
            </div>
          ) : (
            <p className="lap-featured-volume__summary">{display.summary}</p>
          )}
          {model.readerTraces.length > 0 ? (
            <span className="lap-featured-volume__participants" aria-hidden="true">
              {model.readerTraces.map((trace) => (
                <span key={trace.id}>
                  <AvatarChip avatarKey={trace.avatarKey} name={trace.authorName} size={32} />
                </span>
              ))}
            </span>
          ) : null}
          <span className="lap-featured-volume__promise">기록 펼치기</span>
        </div>
      </Link>
    </li>
  );
}

function InvitationBoundary({ publicBasePath }: { publicBasePath: string }) {
  return (
    <aside className="lap-invitation-boundary" aria-label="멤버 참여 안내">
      <h2>다음 책은 함께 읽어요.</h2>
      <div className="lap-invitation-boundary__actions">
        <PublicEntryActions publicBasePath={publicBasePath} />
      </div>
    </aside>
  );
}

function EditorialStrip({
  model,
  publicBasePath,
}: {
  model: LivingArchivePreviewModel;
  publicBasePath: string;
}) {
  return (
    <section className="lap-editorial-strip" aria-label="공개 기록 안내">
      {!model.latest && <p role="status">첫 기록을 준비하고 있습니다</p>}
      <Link className="lap-archive-index" to={publicRecordsHref(publicBasePath)}>
        <strong>우리의 책장</strong>
        <span>공개 기록 보기</span>
      </Link>
    </section>
  );
}

export function LivingArchivePreviewPage({ model, publicBasePath }: LivingArchivePreviewPageProps) {
  const historicalSessions = model.latest
    ? model.sessions.filter((session) => session.sessionId !== model.latest?.sessionId)
    : [];

  return (
    <main
      className="living-archive-preview"
      aria-labelledby="living-archive-preview-title"
      data-public-base-path={publicBasePath}
      data-club-name={model.clubName}
    >
      <header className="living-archive-preview__header">
        <Link className="living-archive-preview__identity" to={publicBasePath || "/"}>
          <span className="living-archive-preview__wordmark" role="img" aria-label="ReadMates" />
        </Link>
        <div className="living-archive-preview__navigation">
          <Link className="lap-cta-link" to={publicRecordsHref(publicBasePath)}>공개 기록 보기</Link>
        </div>
      </header>

      <section className="living-archive-preview__statement">
        <h1 id="living-archive-preview-title">책 사이에<br /><span>사람이</span> 남습니다</h1>
        <p>서로 다른 문장이 한 권의 기억이 됩니다</p>
      </section>

      <section className="lap-shelf" aria-label={model.clubName + " 공개 기록 서가"}>
        <ol className="lap-shelf__featured" aria-label="최근 공개 기록">
          <FeaturedVolume model={model} publicBasePath={publicBasePath} />
        </ol>
        <ReaderTraces traces={model.latestDetail ? model.readerTraces.slice(1) : model.readerTraces} />
        <div className="lap-next-entry">
          <InvitationBoundary publicBasePath={publicBasePath} />
        </div>
        <ol className="lap-shelf__history" aria-label="지난 공개 기록" aria-description="최근 다섯 권">
          {historicalSessions.slice(0, 5).map((session) => (
            <HistoricalSpine
              key={session.sessionId}
              publicBasePath={publicBasePath}
              session={session}
            />
          ))}
        </ol>
      </section>

      <EditorialStrip model={model} publicBasePath={publicBasePath} />
    </main>
  );
}
