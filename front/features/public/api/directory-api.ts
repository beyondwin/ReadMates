import { z } from "zod";
import { readmatesPublicFetch } from "@/shared/api/client";
import { normalizedClubSlug } from "@/shared/security/club-slug";

const entry = z
  .object({
    name: z.string().min(1),
    tagline: z.string(),
    slug: z.string().refine((value) => !!value && normalizedClubSlug(value) === value),
  })
  .strict();

export async function fetchDirectory() {
  return entry.array().parse(await readmatesPublicFetch("/api/public/clubs"));
}
