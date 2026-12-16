import { usePublicReader } from "../model/public-reader";
import { Link } from "@/features/public/ui/public-link";
import { MemberStartLink } from "@/shared/ui/member-start-link";

export function PublicEntryActions({ publicBasePath = "" }: { publicBasePath?: string }) {
  const { appHref, clubSlug, label, status, signedIn } = usePublicReader(publicBasePath);

  if (status) return <Link to={appHref} className="btn btn-primary">{label}</Link>;

  return (
    <>
      <Link to={appHref} className="btn btn-primary">
        둘러보기
      </Link>
      <MemberStartLink className="btn btn-ghost" returnTo={appHref} clubSlug={clubSlug}>
        {signedIn ? "이 클럽 참여 신청" : "멤버로 시작"}
      </MemberStartLink>
    </>
  );
}
