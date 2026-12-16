import type { LoaderFunctionArgs } from "react-router";
import { fetchMyArchiveQuestions, fetchMyArchiveReviews, fetchMyJourney } from "@/features/archive/api/archive-api";
import type { ArchiveQuestionItem, ArchiveReviewItem } from "@/features/archive/model/archive-model";
import type { MyJourneyPage } from "@/features/archive/model/my-reading-shelf-model";
import { emptyMyJourneyPage } from "@/features/archive/model/my-reading-shelf-model";
import { loadArchiveMemberAuth } from "@/features/archive/route/archive-loader-auth";
import { clubSlugFromLoaderArgs } from "@/shared/auth/member-app-loader";
import { canWriteMemberActivity } from "@/shared/auth/member-app-access";

export type MyRecordsData = MyJourneyPage & {
  reader?: { userId: string; membershipId: string };
  questions?: ArchiveQuestionItem[] | null;
  reviews?: ArchiveReviewItem[] | null;
};

export async function myRecordsLoader(args?: LoaderFunctionArgs): Promise<MyRecordsData> {
  const access = await loadArchiveMemberAuth(args);
  if (!access.allowed) return emptyMyJourneyPage();

  const context = { clubSlug: clubSlugFromLoaderArgs(args) };
  const journey = fetchMyJourney(context, { limit: 12 });
  const { userId, membershipId } = access.auth;
  if (!canWriteMemberActivity(access.auth) || !userId || !membershipId) return journey;

  const [history, questions, reviews] = await Promise.all([
    journey,
    fetchMyArchiveQuestions(context, { limit: 4 }).then(
      (page) => page.items,
      () => null,
    ),
    fetchMyArchiveReviews(context, { limit: 2 }).then(
      (page) => page.items,
      () => null,
    ),
  ]);
  return { ...history, reader: { userId, membershipId }, questions, reviews };
}
