import { ReaderIcon } from "@readmates/design-system";
import { Link } from "@/features/public/ui/public-link";
import { readmatesReturnState, publicRecordsReturnTarget, type ReadmatesReturnTarget } from "@/features/public/ui/public-route-continuity";
import type { PublicSessionDetailView } from "@/features/public/model/public-display-model";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { BookCover } from "@/shared/ui/book-cover";
import { displayText, getPublicSessionShowcaseDisplay } from "@/features/public/model/public-display-model";
import { PublicEntryActions } from "@/features/public/ui/public-entry-actions";

type PublicSessionProps = {
  session: PublicSessionDetailView;
  returnTarget?: ReadmatesReturnTarget;
  publicBasePath?: string;
  nextHref?: string;
};

export default function PublicSession({
  session,
  returnTarget = publicRecordsReturnTarget,
  publicBasePath = "",
  nextHref,
}: PublicSessionProps) {
  const { bookTitle, bookAuthor, dateLabel, summary } =
    getPublicSessionShowcaseDisplay(session);
  const highlightCount = session.highlights.length;
  const oneLinerCount = session.oneLiners.length;

  const lead = summary.match(/^.{1,86}?(?:[.!?。][”’"]?(?=\s|$)|(?=\n|$))/u)?.[0] ?? "";
  return (
    <main className="page-frame public-session-record">
      <section className="public-session-record__header">
        <div className="container nr-record-spread">
          <div className="public-session-record__identity">
            <BookCover title={bookTitle} author={bookAuthor} imageUrl={session.bookImageUrl} width="100%" />
            <div>
              <div className="eyebrow" style={{ marginBottom: 14 }}>
                {session.sessionNumber}번째 모임 &nbsp; / &nbsp; {dateLabel.replace(/^\d{4}\.(\d{2})\.(\d{2})$/, "$1월 $2일")}
              </div>
              <h1 className="h1 editorial" style={{ margin: 0 }}>
                {bookTitle}
              </h1>
              <div className="small" style={{ marginTop: 10 }}>
                {bookAuthor}
              </div>
            </div>
          </div>
          <article className="rm-document-panel public-session-document">
            <Link to={returnTarget.href} className="nr-record-return">
              <ReaderIcon name="previous" size={18} /> {returnTarget.label}
            </Link>
            <p className="public-session-summary-text editorial">{lead && <strong>{lead}</strong>}{summary.slice(lead.length).trimStart()}</p>
            <section className="nr-public-lines">
              <h2>공개 한줄평</h2>
              {oneLinerCount > 0 ? (
                <div className="public-note-oneliner-grid">
                  {session.oneLiners.map((oneLiner, index) => {
                    const authorName = displayText(oneLiner.authorName, "익명");
                    const text = displayText(oneLiner.text, "한줄평이 준비 중입니다.");

                    return (
                      <article
                        className="public-note-oneliner-card"
                        key={`${index}-${oneLiner.authorName}-${oneLiner.text}`}
                      >
                        <p className="public-note-oneliner-card__quote editorial">{text}</p>
                        <div className="row public-note-author-row">
                          <AvatarChip avatarKey={oneLiner.avatarKey} name={authorName} label="" sizeRole="dense" />
                          <span className="small">{authorName}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : <p>아직 함께 남긴 한줄평이 없습니다.</p>}
            </section>
            {highlightCount > 0 && (
              <details className="nr-public-extras">
                <summary>회차 하이라이트 · {highlightCount}</summary>
                <div className="public-note-highlight-list">
                  {session.highlights.map((highlight, index) => {
                    const authorName = highlight.authorName?.trim();
                    return (
                      <article className="public-note-highlight-row" key={`${highlight.sortOrder}-${index}`}>
                        <p className="public-note-highlight-row__quote editorial">
                          {displayText(highlight.text, "회차 하이라이트가 준비 중입니다.")}
                        </p>
                        {authorName && (
                          <div className="row public-note-author-row">
                            <AvatarChip avatarKey={highlight.avatarKey} name={authorName} label="" sizeRole="dense" />
                            <span className="small">{authorName}</span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </details>
            )}
            {nextHref && (
              <Link className="nr-record-return" to={nextHref} state={readmatesReturnState(returnTarget)}>
                다음 기록 <ReaderIcon name="next" size={18} />
              </Link>
            )}
            <div className="public-membership-panel__actions">
              <PublicEntryActions publicBasePath={publicBasePath} />
            </div>
          </article>
        </div>
      </section>
    </main>
  );
}
