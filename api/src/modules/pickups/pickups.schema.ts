import { z } from 'zod';

const date = z.iso.date('Use a real date (YYYY-MM-DD)');

export const fromSchema = z.iso
  .date('from must be a real date (YYYY-MM-DD)')
  .optional();

export const listPickupsSchema = z
  .object({
    from: date.optional(),
    to: date.optional(),
    status: z
      .enum(['SCHEDULED', 'COLLECTED', 'MISSED', 'CANCELLED', 'UNCONFIRMED'])
      .optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'to must be on or after from',
    path: ['to'],
  });

export type ListPickupsQuery = z.infer<typeof listPickupsSchema>;
