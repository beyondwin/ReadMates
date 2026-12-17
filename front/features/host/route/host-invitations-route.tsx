import { useMemo } from "react";
import { useLoaderData, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { HostInvitationListPage } from "@/features/host/api/host-contracts";
import HostInvitations from "@/features/host/ui/host-invitations";
import { createHostInvitationsActions } from "./host-invitations-data";

export function HostInvitationsRoute() {
  const invitations = useLoaderData() as HostInvitationListPage;
  const { clubSlug } = useParams<{ clubSlug: string }>();
  const queryClient = useQueryClient();
  const actions = useMemo(
    () => createHostInvitationsActions(queryClient, { clubSlug }),
    [queryClient, clubSlug],
  );

  // Remount per club so a request still in flight cannot show one club's link in another.
  return <HostInvitations key={clubSlug ?? ""} initialInvitations={invitations} actions={actions} />;
}
