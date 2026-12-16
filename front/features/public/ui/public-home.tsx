import { PublicEntryActions } from "./public-entry-actions";
import { usePublicReader } from "../model/public-reader";
import { useId } from "react";
import { InvitationGuide } from "@/shared/ui/invitation-guide";
import { publicAboutHref, publicRecordsHref } from "@/features/public/model/public-paths";
import { Link } from "./public-link";
import "./public-home.css";

type Introduction = { basePath: string; name: string; description: string; cadence?: string };
type PublicHomeProps = {
  clubs: Introduction[];
  scoped?: boolean;
  loading?: boolean;
  onRetry?: () => void;
  loginHref?: string;
};

export default function PublicHome({ clubs, scoped, loading, onRetry, loginHref = "/login" }: PublicHomeProps) {
  const { signedIn } = usePublicReader("");
  const ink = useId();
  const filter = `url("#${ink}")`;
  return (
    <main className="nr-directory">
      <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <filter id={ink} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.5 -1.5 0 0 -0.14"
              result="redMask"
            />
            <feFlood floodColor="var(--accent)" />
            <feComposite in2="redMask" operator="in" />
            <feComposite in2="SourceGraphic" operator="atop" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="1.025" />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>
      <section className="nr-public-heading">
        <div>
          <h1 aria-label="같은 책, 다른 질문.">
            같은 책,
            <br />
            <span>
              다른 질문.
              <svg viewBox="0 0 196 16" preserveAspectRatio="none" aria-hidden="true">
                <path d="M1 9Q36 0 130 5Q168 6 195 12Q113 6 15 12L38 8Z" fill="currentColor" />
              </svg>
            </span>
          </h1>
          <p>한 권을 읽고, 서로의 질문으로 만나요.</p>
          {signedIn ? <Link className="nr-write" to="/app">내 클럽으로 <i className="nr-icon nr-next" aria-hidden="true" /></Link> :
            <InvitationGuide><Link to={loginHref}>기존 멤버 로그인</Link></InvitationGuide>}
        </div>
        <div
          className="nr-ensemble"
          style={{ filter }}
          role="img"
          aria-label="펼친 책에서 뛰어오른 물고기를 발견한 세 독자"
        />
      </section>
      <h2 className="nr-browse">클럽 둘러보기</h2>
      {loading ? (
        <p role="status">클럽을 불러오는 중</p>
      ) : onRetry ? (
        <div role="alert">
          클럽을 불러오지 못했어요.{" "}
          <button type="button" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      ) : clubs.length === 0 ? (
        <p>지금 소개할 클럽이 없어요.</p>
      ) : (
        <div className="nr-clubs">
          {clubs.map((club) => (
            <Link key={club.basePath} to={publicAboutHref(club.basePath)}>
              <span className="nr-thumbnail" aria-hidden="true" style={{ filter: `contrast(1.06) ${filter}` }} />
              <div>
                {club.cadence && <small>{club.cadence}</small>}
                <h3>
                  {club.name}
                  <i className="nr-icon nr-next" aria-hidden="true" />
                </h3>
                <p>{club.description}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
      <small className="nr-policy">초대받은 분은 초대장에서 참여를 신청할 수 있어요.</small>
      {!loading && !onRetry && clubs.length === 1 && (
        <nav className="nr-entry" aria-label="클럽 바로가기">
          <Link to={publicRecordsHref(clubs[0].basePath)}>최근 공개 기록 보기</Link>
          {scoped && <PublicEntryActions publicBasePath={clubs[0].basePath} />}
        </nav>
      )}
    </main>
  );
}
