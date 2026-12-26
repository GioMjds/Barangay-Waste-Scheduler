import z from 'zod';

export const createReportSchema = z
  .object({
    note: z
      .string()
      .trim()
      .max(300)
      .refine((v) => !v.includes('\0'), 'Invalid characters')
      .optional(),
  })
  .default({});

export type CreateReportInput = z.infer<typeof createReportSchema>;
