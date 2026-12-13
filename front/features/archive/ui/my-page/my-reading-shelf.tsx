import { appFeedbackHref, appSessionHref } from "../archive-route-continuity";
import { Link } from "../archive-link";
import { ReaderAction } from "@readmates/design-system";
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
          <span className="eyebrow">내게 온 피드백 →</span>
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
      <section className="nr-my-writing">
        <h2>내가 남긴 글 <Link to="/app/me/records">모두 읽기 →</Link></h2>
        {writing?.map(item=><Link key={item.section} to={appSessionHref(item.sessionId,item.section==="reviews"?"long-reviews":"questions")}>
          <b>{item.section==="questions"?"질문":"서평"} · {item.bookTitle}</b><span>{item.text}</span>
        </Link>)}
        {profile.currentSessionId && canEditProfile && <Link to="/app/session/current?panel=after">한줄평 쓰기 →</Link>}
      </section>
      <nav aria-label="내 글" className="nr-my-links">
        {viewModel.recordTraces.map((item) => (
          <Link key={item.kind} to={"/app/archive?view=" + item.kind}>
            <ReaderAction icon={item.kind === "questions" ? "book" : "underline"} detail={item.value + item.unit}>
              {item.kind === "questions" ? "내 질문" : "내 서평"}
            </ReaderAction>
          </Link>
        ))}
        {profile.membershipStatus === "ACTIVE" && <>
          <Link to="/app/me/reading"><ReaderAction icon="underline">내 밑줄</ReaderAction></Link>
          <Link to="/app/me/reading?view=year"><ReaderAction icon="book">연간 결산</ReaderAction></Link>
        </>}
        <Link to="/app/me/records">
          <ReaderAction icon="library">내 기록</ReaderAction>
        </Link>
      </nav>
      <RecentReadingList items={recentReadings} archiveSessionsHref={archiveSessionsHref} />
      <ReadingAchievementSummary viewModel={viewModel} />
      <MemberSpaceUtilityNav notificationsHref={notificationsHref} settingsHref={settingsHref} />
    </main>
  );
}
