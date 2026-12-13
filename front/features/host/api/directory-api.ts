import { z } from "zod";
import { readmatesFetch } from "@/shared/api/client";

const preference = z.object({
  entry: z.object({ slug: z.string(), name: z.string(), tagline: z.string() }),
  listed: z.boolean(),
  eligible: z.boolean(),
  version: z.string().min(1),
});

export async function directoryPreference(clubSlug: string, change?: { listed: boolean; version: string }) {
  const response = await readmatesFetch(
    "/api/host/directory",
    change ? { method: "PUT", body: JSON.stringify(change) } : undefined,
    { clubSlug },
  );
  const data = preference.parse(response);
  if (data.entry.slug !== clubSlug) throw new Error("Club changed");
  return data;
}
