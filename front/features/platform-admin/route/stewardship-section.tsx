import { useClubStewardship } from "../queries/stewardship-queries";
import { StewardshipPanel } from "../ui/stewardship-panel";

export function StewardshipSection({
  club,
}: {
  club: { clubId: string; name: string; slug: string; status: string };
}) {
  const actions = useClubStewardship(club.clubId);
  if (club.status !== "ACTIVE" && club.status !== "SUSPENDED") return null;
  return (
    <StewardshipPanel {...actions} name={club.name} slug={club.slug} suspended={club.status === "SUSPENDED"} />
  );
}
