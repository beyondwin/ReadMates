import {
  fetchMyJourney,
  fetchMyPage,
  fetchMyFeedbackDocuments,
  fetchMyArchiveQuestions,
  fetchMyArchiveReviews,
} from "@/features/archive/api/archive-api";
import type { MyJourneyPage, MyPageResponse } from "@/features/archive/api/archive-contracts";
import { canWriteMemberActivity } from "@/shared/auth/member-app-access";
import { inactiveMyPageProfile } from "@/features/archive/model/archive-model";
import { emptyMyJourneyPage } from "@/features/archive/model/my-reading-shelf-model";
import { loadArchiveMemberAuth } from "@/features/archive/route/archive-loader-auth";
import { clubSlugFromLoaderArgs } from "@/shared/auth/member-app-loader";
import type { LoaderFunctionArgs } from "react-router";

export type MyPageRouteData = {
  profile: MyPageResponse;
  journey: MyJourneyPage;
  feedback?: {sessionId: string; bookTitle: string; sessionNumber: number; date: string};
  writing?: { text: string; bookTitle: string; sessionId: string; section: "questions" | "reviews" }[];
};

export async function myPageLoader(args?: LoaderFunctionArgs): Promise<MyPageRouteData> {
  const access = await loadArchiveMemberAuth(args);

  if (!access.allowed) {
    return {
      profile: inactiveMyPageProfile(access.auth),
      journey: emptyMyJourneyPage(),
    };
  }

  const context = { clubSlug: clubSlugFromLoaderArgs(args) };
  const writable = canWriteMemberActivity(access.auth);
  const [profile, journey, question, review, feedback] = await Promise.all([
    fetchMyPage(context),
    fetchMyJourney(context, { limit: 3 }),
    writable
      ? fetchMyArchiveQuestions(context, { limit: 1 }).then(
          (page) => page.items[0],
          () => null,
        )
      : null,
    writable
      ? fetchMyArchiveReviews(context, { limit: 1 }).then(
          (page) => page.items[0],
          () => null,
        )
      : null,
    writable
      ? fetchMyFeedbackDocuments(context, {limit:1}).then(
          (page) => page.items[0],
          () => null,
        )
      : null,
  ]);

  const writing = [
    ...(question ? [{ ...question, section: "questions" as const }] : []),
    ...(review ? [{ ...review, section: "reviews" as const }] : []),
  ];
  return { profile, journey, ...(feedback && {feedback}), ...(writing.length && { writing }) };
}
