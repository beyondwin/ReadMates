import { useQueryClient } from "@tanstack/react-query";
import { currentSessionQuery } from "@/features/current-session/queries/current-session-queries";
import { preparationKey } from "@/features/current-session/queries/preparation-drafts";
import {
  normalizeInitialQuestionInputs,
  MAX_QUESTION_INPUT_COUNT,
} from "@/features/current-session/model/current-session-form-model";
import { useLoaderData, useParams, useNavigate } from "react-router";
import { scopedAppPath, type MemberAppAccess } from "@/shared/auth/member-app-loader";
import { ReadingRoute } from "@/features/archive/route/reading-route";
import { insertPassage, type Passage } from "@/features/archive/model/reading-year";

export default function PersonalReadingPage() {
  const client = useQueryClient();
  const { auth } = useLoaderData() as MemberAppAccess;
  const { clubSlug } = useParams();
  const navigate = useNavigate();
  async function prepare(sessionId: string, passage: Passage) {
    const { currentSession: session } = await client.fetchQuery({
      ...currentSessionQuery({ clubSlug }),
      staleTime: 0,
    });
    if (!session || session.sessionId !== sessionId) return "이번 모임이 바뀌었어요. 밑줄은 그대로 보관됩니다.";
    const key = [...preparationKey(auth.userId, clubSlug, auth.membershipId, sessionId), "question"];
    const draft =
      client.getQueryData<string[]>(key) ?? normalizeInitialQuestionInputs(session.myQuestions).map((q) => q.text);
    const result = insertPassage(draft, passage, MAX_QUESTION_INPUT_COUNT);
    if (!result) return "질문 칸이 모두 찼어요. 이번 모임에서 빈 칸을 만든 뒤 다시 옮겨 주세요.";
    client.setQueryData(key, result.next);
    await navigate(scopedAppPath(clubSlug) + "/session/current?panel=write&question=" + (result.index + 1));
    return undefined;
  }
  return <ReadingRoute prepare={prepare} />;
}
