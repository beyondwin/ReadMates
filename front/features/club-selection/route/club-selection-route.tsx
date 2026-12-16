import { Link, useLoaderData } from "react-router";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import type { ReactNode } from "react";
import { ClubSelectionPage } from "@/features/club-selection/ui/club-selection-page";

export function ClubSelectionRoute({ accountActions }: { accountActions?: ReactNode }) {
  const auth = useLoaderData() as AuthMeResponse;

  return <ClubSelectionPage auth={auth} linkComponent={Link} accountActions={accountActions} />;
}
