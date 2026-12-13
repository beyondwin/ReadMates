import { useMutation, useQueryClient } from "@tanstack/react-query";
import { reviewAction, confirmAction } from "../api/stewardship-api";
import type { ClubCommand, ClubReview } from "../model/stewardship";
import { refreshAdminViews } from "./refresh-admin-views";

export function useClubStewardship(id: string) {
  const client = useQueryClient();
  const review = useMutation({
    mutationFn: (input: ClubCommand) => reviewAction(id, input),
    retry: false,
    gcTime: 0,
  });
  const commit = useMutation({
    mutationFn: (input: ClubReview) => confirmAction(id, input),
    retry: false,
    gcTime: 0,
    onSettled: async () => {
      refreshAdminViews(client);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["platform-admin"] }),
        client.invalidateQueries({ queryKey: ["public"] }),
      ]);
    },
  });
  return { review: review.mutateAsync, commit: commit.mutateAsync };
}
