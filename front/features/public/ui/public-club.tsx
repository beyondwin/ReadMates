import { getPublicClubDisplay, type PublicClubView } from "@/features/public/model/public-display-model";
import { READING_SAI_CADENCE, readingSaiIntroduction } from "@/features/public/model/public-copy";
import { usePublicReader } from "../model/public-reader";
import { publicRecordsHref } from "@/features/public/model/public-paths";
import { BASELINE_PUBLIC_CLUB_SLUG } from "@/features/public/model/public-url-policy";
import { Link } from "@/features/public/ui/public-link";

type PublicClubProps = {
  data: PublicClubView;
  publicBasePath?: string;
};

export default function PublicClub({ data, publicBasePath = "" }: PublicClubProps) {
  const { clubName, tagline, about } = getPublicClubDisplay(data);
  const { appHref, clubSlug, label } = usePublicReader(publicBasePath);
  const baseline = clubSlug === BASELINE_PUBLIC_CLUB_SLUG;

  return (
    <main className="nr-intro">
      <div className="nr-intro-art" aria-hidden="true" />
      <div>
        {baseline && <p className="nr-intro-cadence">{READING_SAI_CADENCE}</p>}
        <h1>{clubName}</h1>
        <p className="nr-intro-tagline">{tagline}</p>
        <p className="nr-intro-description">{baseline ? readingSaiIntroduction(about) : about}</p>
        <Link className="nr-write" to={publicRecordsHref(publicBasePath)}>
          지난 이야기 읽기 <i className="nr-icon nr-next" aria-hidden="true" />
        </Link>
        <Link className="nr-intro-guest" to={appHref}>
          {label} <i className="nr-icon nr-next" aria-hidden="true" />
        </Link>
      </div>
    </main>
  );
}
