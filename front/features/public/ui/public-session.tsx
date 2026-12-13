import { ReaderIcon } from "@readmates/design-system";
import { Link } from "@/features/public/ui/public-link";
import { publicRecordsReturnTarget, type ReadmatesReturnTarget } from "@/features/public/ui/public-route-continuity";
import type { PublicSessionDetailView } from "@/features/public/model/public-display-model";
import { AvatarChip } from "@/shared/ui/avatar-chip";
import { BookCover } from "@/shared/ui/book-cover";
import { displayText, getPublicSessionShowcaseDisplay } from "@/features/public/model/public-display-model";
import { PUBLIC_MEMBERSHIP_NOTE } from "@/features/public/model/public-copy";
import { PublicEntryActions } from "@/features/public/ui/public-entry-actions";

type PublicSessionProps = {
  session: PublicSessionDetailView;
  returnTarget?: ReadmatesReturnTarget;
  publicBasePath?: string;
};

export default function PublicSession({
  session,
  returnTarget = publicRecordsReturnTarget,
  publicBasePath = "",
}: PublicSessionProps) {
  const { bookTitle, bookAuthor, dateLabel, summary, recordDensityLabel, showcaseStateLabel } =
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
                공개 기록 · No.{session.sessionNumber} · {dateLabel}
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
            <Link to={returnTarget.href} className="desktop-only nr-record-return">
              <ReaderIcon name="previous" size={18} /> {returnTarget.label}
            </Link>
            <p className="public-session-summary-text editorial">{lead && <strong>{lead}</strong>}{summary.slice(lead.length).trimStart()}</p>
          </article>
        </div>
      </section>

      <section className="public-section public-section--subtle">
        <div className="container container-sm">
          <div className="public-section-head">
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                회차 하이라이트 · {highlightCount}
              </div>
              <h2 className="h2 editorial" style={{ margin: 0 }}>
                모임에서 남은 문장
              </h2>
            </div>
          </div>
          {highlightCount > 0 ? (
            <div className="public-note-highlight-list">
              {session.highlights.map((highlight, index) => {
                const authorName = displayText(highlight.authorName, "읽는사이");
                const text = displayText(highlight.text, "회차 하이라이트가 준비 중입니다.");

                return (
                  <article
                    className="public-note-highlight-row"
                    key={`${index}-${highlight.sortOrder}-${highlight.authorName ?? "readmates"}-${highlight.text}`}
                  >
                    <p className="public-note-highlight-row__quote editorial">{text}</p>
                    <div className="row public-note-author-row">
                      <AvatarChip avatarKey={highlight.avatarKey} name={authorName} label="" sizeRole="dense" />
                      <span className="small">{authorName}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rm-empty-state public-empty-record">
              <div className="eyebrow">회차 하이라이트</div>
              <div className="h3 editorial" style={{ marginTop: 10 }}>
                아직 회차 하이라이트가 없습니다
              </div>
              <p className="body" style={{ margin: "12px 0 0" }}>
                이번 기록은 요약 중심으로 발행되었습니다. 대표 문장이 정리되면 이 영역에 보관됩니다.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="public-section">
        <div className="container container-sm">
          <div className="public-section-head">
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                함께 남긴 한줄평 · {oneLinerCount}
              </div>
              <h2 className="h2 editorial" style={{ margin: 0 }}>
                짧게 남긴 감상
              </h2>
            </div>
          </div>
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
          ) : (
            <div className="rm-empty-state public-empty-record">
              <div className="eyebrow">함께 남긴 한줄평</div>
              <div className="h3 editorial" style={{ marginTop: 10 }}>
                아직 함께 남긴 한줄평이 없습니다
              </div>
              <p className="body" style={{ margin: "12px 0 0" }}>
                멤버가 공개해도 좋은 짧은 감상을 남기면 이 영역에 모입니다.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="public-section public-section--subtle">
        <div className="container container-sm">
            <header className="public-document-head">
              <div>
                <div className="eyebrow">요약</div>
                <h2 className="h2 editorial" style={{ margin: "8px 0 0" }}>
                  회차 기록
                </h2>
                <span className="badge badge-dot public-session-document__badge">{showcaseStateLabel}</span>
                <p className="small muted" style={{ margin: "8px 0 0" }}>
                  {recordDensityLabel}
                </p>
              </div>
              <dl className="public-session-meta" aria-label="공개 모임 메타데이터">
                <div>
                  <dt>회차 하이라이트</dt>
                  <dd>{highlightCount}</dd>
                </div>
                <div>
                  <dt>함께 남긴 한줄평</dt>
                  <dd>{oneLinerCount}</dd>
                </div>
              </dl>
            </header>
          <div className="rm-document-panel public-membership-panel">
            <div className="eyebrow" style={{ marginBottom: 12 }}>
              함께 읽기
            </div>
            <div className="h3 editorial">기록은 누구나 읽고, 참여는 초대받은 멤버가 합니다</div>
            <p className="body" style={{ color: "var(--text-2)", marginTop: 12, maxWidth: 520 }}>
              {PUBLIC_MEMBERSHIP_NOTE}
            </p>
            <div className="public-membership-panel__actions">
              <PublicEntryActions publicBasePath={publicBasePath} />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
