import z from 'zod';

const name = z.string().trim().min(1);
const id = z.number().int().positive();

export const createStreetSchema = z.object({ name, barangayId: id });
export const updateStreetSchema = z.object({ name });

export type CreateStreetInput = z.infer<typeof createStreetSchema>;
export type UpdateStreetInput = z.infer<typeof updateStreetSchema>;

export const streetResponseSchema = z.object({
  id,
  name: z.string(),
  barangayId: id,
  createdAt: z.date().transform((date) => date.toISOString()),
});

export type StreetResponse = z.infer<typeof streetResponseSchema>;
