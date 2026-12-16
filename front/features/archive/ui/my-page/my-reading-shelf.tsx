import { appFeedbackHref, appSessionHref } from "../archive-route-continuity";
import { Link } from "../archive-link";
import { ReaderAction, ReaderIcon } from "@readmates/design-system";
import type { MyPageProfile } from "@/features/archive/model/archive-model";
import type { MemberSpaceViewModel } from "@/features/archive/model/my-reading-shelf-model";
import { MemberProfileSummary } from "./member-profile-summary";
import { MemberSpaceOverview } from "./member-space-overview";
import { MemberSpaceUtilityNav } from "./member-space-utility-nav";
import { RecentReadingList, type RecentReadingListItem } from "./recent-reading-list";
import { ReadingAchievementSummary } from "./reading-achievement-summary";
import type { SaveProfile } from "./types";

export type MyReadingShelfProps = {
  latestFeedback?: {sessionId: string; bookTitle: string; sessionNumber: number; date: string};
  writing?: {text:string; bookTitle:string; sessionId:string; section:"questions"|"reviews"}[];
  profile: MyPageProfile;
  viewModel: MemberSpaceViewModel;
  recentReadings: RecentReadingListItem[];
  editingFromSettings?: false | "profile" | "avatar";
  dismissSettings?: ()=>void;
  canEditProfile: boolean;
  notificationsHref: string;
  settingsHref: string;
  archiveSessionsHref: string;
  onSaveProfile: SaveProfile;
};

export function MyReadingShelf({
  profile,
  writing, latestFeedback,
  viewModel,
  recentReadings,
  editingFromSettings, dismissSettings, canEditProfile,
  notificationsHref,
  settingsHref,
  archiveSessionsHref,
  onSaveProfile,
}: MyReadingShelfProps) {
  const feedback = latestFeedback ? {
    sessionId: latestFeedback.sessionId, bookTitle: latestFeedback.bookTitle,
    sessionNumberLabel: latestFeedback.sessionNumber + "번째 모임", dateLabel: latestFeedback.date.replaceAll("-", "."),
  } : recentReadings.find(item => item.feedbackStatus === "피드백 있음");
  return (
    <main className="rm-my-shelf rm-member-space">
      <MemberSpaceOverview>
        <MemberProfileSummary
          profile={profile}
          viewModel={viewModel}
          editingFromSettings={editingFromSettings} dismissSettings={dismissSettings}
          canEditProfile={canEditProfile}
          onSaveProfile={onSaveProfile}
        />
      </MemberSpaceOverview>
      {feedback ? (
        <Link to={appFeedbackHref(feedback.sessionId)} className="nr-continue">
          <span className="eyebrow"><ReaderIcon name="letter" size={18} /> 최근 모임 피드백 <ReaderIcon name="next" size={16} /></span>
          <strong>{feedback.bookTitle}</strong>
          <span>{feedback.sessionNumberLabel} · {feedback.dateLabel}</span>
        </Link>
      ) : recentReadings[0] && (
        <Link to={recentReadings[0].href} className="nr-continue">
          <span className="eyebrow">다시 읽기 · {recentReadings[0].sessionNumberLabel}</span>
          <strong>{recentReadings[0].bookTitle}</strong>
          <span>{recentReadings[0].bookAuthor}</span>
        </Link>
      )}
      <div className="nr-shelf-columns">
        <div>
          <section className="nr-my-writing">
            <h2>내가 남긴 글 <Link to="/app/me/records">전체 기록 →</Link></h2>
            {profile.membershipStatus === "ACTIVE" && <Link to="/app/me/reading">내 밑줄 <span>→</span></Link>}
            {profile.currentSessionId && canEditProfile && (
              <Link to="/app/session/current?panel=after">한줄평 쓰기 <span>이번 모임 →</span></Link>
            )}
            {writing?.map(item => (
              <Link key={item.section} to={appSessionHref(item.sessionId, item.section === "reviews" ? "long-reviews" : "questions")}>
                <strong>{item.text}</strong>
                <span>{item.bookTitle} →</span>
              </Link>
            ))}
          </section>
          <MemberSpaceUtilityNav notificationsHref={notificationsHref} settingsHref={settingsHref} />
        </div>
        <div>
          <RecentReadingList items={recentReadings} archiveSessionsHref={archiveSessionsHref} />
          <nav aria-label="내 글" className="nr-my-links">
            {viewModel.recordTraces.map((item) => (
              <Link key={item.kind} to={"/app/archive?view=" + item.kind}>
                <ReaderAction icon={item.kind === "questions" ? "book" : "underline"} detail={item.value + item.unit}>
                  {item.kind === "questions" ? "내 질문" : "내 서평"}
                </ReaderAction>
              </Link>
            ))}
            {profile.membershipStatus === "ACTIVE" && <>
              {canEditProfile && <Link to="/app/me/reflections">
                <ReaderAction icon="letter" detail="나의 회고">대화의 변화</ReaderAction>
              </Link>}
              <Link to="/app/me/reading?view=year"><ReaderAction icon="book">연간 결산</ReaderAction></Link>
            </>}
            <Link to="/app/me/records">
              <ReaderAction icon="library">내 기록</ReaderAction>
            </Link>
          </nav>
        </div>
      </div>
      {profile.role === "HOST" && <Link className="nr-host-return" to="/app/host">모임 운영으로 <ReaderIcon name="next" size={16} /></Link>}
      <details className="nr-reading-totals">
        <summary>누적 독서 활동</summary>
        <ReadingAchievementSummary viewModel={viewModel} />
      </details>
    </main>
  );
}
