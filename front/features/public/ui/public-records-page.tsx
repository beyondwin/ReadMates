import { Fragment, useEffect } from "react";
import { Link } from "@/features/public/ui/public-link";
import {
  readmatesReturnState,
  restoreReadmatesPublicRecordsScroll,
} from "@/features/public/ui/public-route-continuity";
import type { PublicClubView, PublicSessionListItemView } from "@/features/public/model/public-display-model";
import { getPublicRecordShowcaseDisplay, getPublicRecordsDisplay } from "@/features/public/model/public-display-model";
import { BookCover } from "@/shared/ui/book-cover";
import { publicAboutHref, publicRecordsHref, publicSessionHref } from "@/features/public/model/public-paths";
import { PublicEntryActions } from "@/features/public/ui/public-entry-actions";

function PublicRecordIndexRow({
  publicBasePath,
  session,
}: {
  publicBasePath: string;
  session: PublicSessionListItemView;
}) {
  const display = getPublicRecordShowcaseDisplay(session);

  return (
    <Link
      to={publicSessionHref(session, publicBasePath)}
      state={readmatesReturnState({ href: publicRecordsHref(publicBasePath), label: "공개 기록" })}
      className="rm-record-row public-record-index-row"
    >
      <BookCover title={display.title} author={display.author} imageUrl={session.bookImageUrl} width={72} />
      <span className="public-record-index-row__body">
        <span className="public-record-index-row__meta">
          {session.sessionNumber}회 &nbsp; / &nbsp; {display.date.replace(/^\d{4}\.(\d{2})\.(\d{2})$/, "$1월 $2일")}
        </span>
        <span className="editorial public-record-index-row__title">{display.title}</span>
        <span className="body public-record-index-row__author">
          {display.author}
        </span>
      </span>
    </Link>
  );
}

export default function PublicRecordsPage({
  data,
  publicBasePath = "",
  routePathname,
  routeSearch,
}: {
  data: PublicClubView;
  publicBasePath?: string;
  routePathname: string;
  routeSearch: string;
}) {
  useEffect(() => {
    return restoreReadmatesPublicRecordsScroll(routePathname, routeSearch);
  }, [routePathname, routeSearch, data.recentSessions.length]);

  const display = getPublicRecordsDisplay(data);
  const year = data.recentSessions[0]?.date.slice(0, 4);
  const headerDescription = display.showsRecentSubset
    ? "최근 발행한 책과 대화의 흔적을 모았습니다."
    : "모임에서 공개한 글만 모았습니다.";

  return (
    <main className="page-frame public-record-index">
      <section className="page-header">
        <div className="container container-sm">
          <div className="eyebrow" >
            {data.clubName}{year && /^\d{4}$/.test(year) ? "  /  " + year : ""}
            <span className="rm-sr-only">기록 모음</span>
          </div>
          <h1 className="h1 editorial" style={{ margin: 0 }}>
            공개 기록
          </h1>
          <p className="body-lg">
            {headerDescription}
          </p>
        </div>
      </section>

      <section className="public-section">
        <div className="container container-sm">
          <div className="rm-sr-only">
            <div className="small" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 className="small" style={{ margin: 0 }}>
                발행된 기록
              </h2>
              <span aria-hidden="true">·</span>
              <span>{display.countLabel}</span>
            </div>
          </div>

          {display.recentCount > 0 ? (
            <div className="public-record-list">
              {data.recentSessions.map((session, index) => {
                const sessionYear = session.date.slice(0, 4);
                const yearChanged = index > 0 && sessionYear !== data.recentSessions[index - 1]?.date.slice(0, 4);
                return (
                  <Fragment key={session.sessionId}>
                    {yearChanged && /^\d{4}$/.test(sessionYear) && (
                      <h3 className="eyebrow public-record-year">{sessionYear}년</h3>
                    )}
                    <PublicRecordIndexRow publicBasePath={publicBasePath} session={session} />
                  </Fragment>
                );
              })}
            </div>
          ) : (
            <div className="rm-empty-state public-empty-record">
              <div className="eyebrow">공개 기록</div>
              <div className="h3 editorial" style={{ marginTop: 10 }}>
                아직 발행된 공개 기록이 없습니다
              </div>
              <p className="body" style={{ margin: "12px 0 0" }}>
                아직 공개된 기록이 없어도 이 자리는 열어둡니다. 모임 이후 발행된 요약과 한줄평이 생기면 이 목록에서 먼저
                볼 수 있습니다.
              </p>
              <Link to={publicAboutHref(publicBasePath)} className="btn btn-ghost btn-sm" style={{ marginTop: 18 }}>
                클럽 소개 보기
              </Link>
            </div>
          )}
          <footer className="nr-record-invitation">
            <p className="body" style={{ color: "var(--text-2)", marginTop: 12, maxWidth: 620 }}>
              공개 기록은 누구나 읽을 수 있고, 모임 참여는 초대받은 멤버에게만 열려 있습니다.
            </p>
            <div className="public-membership-panel__actions">
              <PublicEntryActions publicBasePath={publicBasePath} />
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
