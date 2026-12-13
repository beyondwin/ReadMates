import { z } from "zod";
import { readmatesFetch } from "@/shared/api/client";
import type { ClubCommand, ClubReview } from "../model/stewardship";

const path = (id: string) => "/api/admin/clubs/" + encodeURIComponent(id) + "/stewardship";
const post = (command: ClubCommand & { confirmation?: string }) => ({
  method: "POST",
  body: JSON.stringify(command),
});
const context = { clubSlug: undefined };

export async function reviewAction(id: string, command: ClubCommand): Promise<ClubReview> {
  const result = z
    .object({
      clubId: z.literal(id),
      action: z.literal(command.action),
      reason: z.literal(command.reason),
      status: z.literal(command.action === "RESTORE" ? "SUSPENDED" : "ACTIVE"),
      club: z.object({ name: z.string().min(1), slug: z.string().min(1) }),
      from: command.from ? z.literal(command.from) : z.null(),
      to: command.to ? z.literal(command.to) : z.null(),
      confirmation: z.string().min(1),
    })
    .parse(await readmatesFetch(path(id) + "/preview", post(command), context));
  return { ...command, ...result.club, confirmation: result.confirmation };
}

export function confirmAction(id: string, { action, reason, from, to, confirmation }: ClubReview) {
  return readmatesFetch<void>(path(id), post({ action, reason, from, to, confirmation }), context);
}
