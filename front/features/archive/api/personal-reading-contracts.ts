import { z } from "zod";

const passage = z.object({
  id: z.string().guid(),
  page: z.number().int().positive(),
  text: z.string(),
  revision: z.number().int().positive(),
});
export const book = z.object({
  sessionId: z.string().guid(),
  number: z.number().int(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string(),
  author: z.string(),
  image: z.string().nullable(),
  open: z.boolean(),
  attended: z.boolean(),
  participating: z.boolean(),
  progress: z.number().nullable(),
  line: z.string().nullable(),
  review: z.string().nullable(),
  questions: z.array(z.string()),
  questionEntries: z.array(z.object({ questionId: z.string().guid(), body: z.string() })).optional(),
  passages: z.array(passage),
});
export type ReadingBook = z.infer<typeof book>;
export type Passage = z.infer<typeof passage>;
export type PassageChange =
  | { sessionId: string; page: number; text: string; id?: string; revision?: number }
  | { remove: Passage };
