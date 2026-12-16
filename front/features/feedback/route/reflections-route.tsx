import { useState } from "react";
import { useLoaderData, useLocation, useNavigate, useParams } from "react-router";
import { canWriteMemberActivity } from "@/shared/auth/member-app-access";
import type { MemberAppAccess } from "@/shared/auth/member-app-loader";
import { isReadmatesApiError } from "@/shared/api/errors";
import { readReflectionRounds } from "../model/feedback-document-model";
import { compareQuotes } from "../api/reflections";
import type { Analyze, ChangeResult, ReflectionChange } from "../model/reflections";
import { useReflections } from "../queries/reflections";
import { ReflectionPage } from "../ui/reflection-page";
import { Link } from "../ui/feedback-link";

export function ReflectionsRoute() {
  const { auth } = useLoaderData() as MemberAppAccess;
  const { clubSlug } = useParams();
  if (!canWriteMemberActivity(auth) || !auth.userId || !auth.membershipId) {
    return (
      <main className="nr-quiet">
        <h1>대화의 변화</h1>
        <p>활동 중인 정식 멤버만 내 발언을 연결하고 회고를 쓸 수 있어요.</p>
        <Link to="/app/me">내 공간으로</Link>
      </main>
    );
  }
  return (
    <PersonalReflections
      key={JSON.stringify([clubSlug, auth.userId, auth.membershipId])}
      userId={auth.userId}
      membershipId={auth.membershipId}
      clubSlug={clubSlug}
    />
  );
}

function forbidden(error: unknown) {
  return isReadmatesApiError(error) && [401, 403].includes(error.status);
}

function PersonalReflections({
  userId,
  membershipId,
  clubSlug,
}: {
  userId: string;
  membershipId: string;
  clubSlug?: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { sheet, change } = useReflections(userId, membershipId, clubSlug);
  const [denied, setDenied] = useState(false);
  const [notice, setNotice] = useState("");
  if (denied || sheet.isError)
    return (
      <main className="nr-quiet">
        <h1>대화의 변화</h1>
        {denied || forbidden(sheet.error) ? (
          <p role="alert">이 클럽의 회고를 열 권한이 없어요.</p>
        ) : (
          <>
            <p role="alert">회고를 불러오지 못했어요.</p>
            <button type="button" className="nr-write" onClick={() => void sheet.refetch()}>
              다시 시도
            </button>
          </>
        )}
        <Link to="/app/me">내 공간으로</Link>
      </main>
    );
  if (!sheet.data)
    return (
      <main className="nr-quiet" role="status">
        두 모임의 대화를 펼치고 있어요.
      </main>
    );

  const analyze: Analyze = async (pair, signal) => {
    setNotice("");
    try {
      return { insight: await compareQuotes(clubSlug, pair, signal) };
    } catch (error) {
      if (signal.aborted) return null;
      if (forbidden(error)) {
        setDenied(true);
        return null;
      }
      const status = isReadmatesApiError(error) ? error.status : null;
      switch (status) {
        case 404:
        case 409:
          setNotice("발언이 바뀌었어요. 두 모임의 인용문을 다시 확인해 주세요.");
          await sheet.refetch();
          return null;
        case 400:
          return { error: "두 모임에 내 발언이 연결되어 있는지 인용문을 확인해 주세요." };
        case 429:
          return { error: "다른 요청을 처리하고 있어요. 잠시 후 다시 시도해 주세요." };
        case 503:
          return { error: "지금은 로컬 AI를 사용할 수 없어요. 잠시 후 다시 시도해 주세요." };
        default:
          return { error: "AI 질문을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요." };
      }
    }
  };

  async function write(request: ReflectionChange): Promise<ChangeResult> {
    setNotice("");
    try {
      await change.mutateAsync(request);
      setNotice("body" in request ? "회고를 저장했어요." : "회고를 삭제했어요.");
      return "saved";
    } catch (error) {
      if (forbidden(error)) setDenied(true);
      else if (isReadmatesApiError(error) && [404, 409].includes(error.status)) {
        await sheet.refetch();
        setNotice("발언 연결이나 회고가 바뀌어 최신 내용을 불러왔어요. 다시 확인해 주세요.");
        return "conflict";
      }
      return "failed";
    } finally {
      change.reset();
    }
  }
  return (
    <ReflectionPage
      sheet={sheet.data}
      rounds={readReflectionRounds(location.state)}
      onChoose={(reflectionRounds) => {
        const { pathname, search, hash } = location;
        void navigate({ pathname, search, hash }, {
          replace: true,
          preventScrollReset: true,
          state: { ...location.state, reflectionRounds },
        });
      }}
      write={write}
      analyze={analyze}
      notice={notice}
      clearNotice={() => setNotice("")}
    />
  );
}
