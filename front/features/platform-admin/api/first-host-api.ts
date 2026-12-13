import { z } from "zod";
import { readmatesFetch } from "@/shared/api/client";
import type { HostCommand, HostReview, HostStatus } from "../model/first-host";

const action = z.enum(["INVITE", "ASSIGN", "RESEND"]);
const timestamp = z.string().refine(value => Number.isFinite(Date.parse(value)));
const path = (id: string) => "/api/admin/clubs/" + encodeURIComponent(id) + "/first-host";
const context = {clubSlug: undefined};
const post = (body: unknown) => ({method: "POST", body: JSON.stringify(body)});

export async function fetchHostStatus(id: string): Promise<HostStatus> {
  return z.object({
    clubId: z.literal(id), version: z.string().min(1), checkedAt: timestamp, expiresAt: timestamp.nullable(),
    state: z.enum(["MISSING","EXPIRED","REVOKED","INVITED","FAILED","ASSIGNED","BLOCKED"]),
    actions: z.array(action), delivery: z.enum(["SENT","FAILED","SKIPPED"]).nullable(),
  }).parse(await readmatesFetch(path(id), undefined, context));
}

export async function previewHost(id: string, command: HostCommand): Promise<HostReview> {
  const review = z.object({
    clubId: z.literal(id), name: z.string().min(1), slug: z.string().min(1), clubName: z.string().min(1),
    email: z.literal(command.email.trim().toLowerCase()), action: z.literal(command.action), confirmation: z.string().min(1),
  });
  return review.parse(await readmatesFetch(path(id) + "/preview", post(command), context));
}

export async function confirmHost(id: string, command: HostCommand & {confirmation: string}) {
  return z.object({clubId: z.literal(id), action: z.literal(command.action)})
    .parse(await readmatesFetch(path(id), post(command), context));
}
