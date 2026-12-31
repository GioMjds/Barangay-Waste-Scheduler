import { z } from 'zod';

const date = z.iso.date('Use a real date (YYYY-MM-DD)');
const positiveId = z.number().int().positive();

export const pickupStatusSchema = z.enum([
  'SCHEDULED',
  'COLLECTED',
  'MISSED',
  'CANCELLED',
  'UNCONFIRMED',
]);

export const wasteTypeSchema = z.enum([
  'BIODEGRADABLE',
  'RECYCLABLE',
  'RESIDUAL',
  'SPECIAL',
]);

export const collectedBySchema = z.enum(['BARANGAY', 'CITY']);

const time = z.string().transform((value) => value.slice(0, 5));

const dateString = z.union([
  z.string(),
  z.date().transform((value) => value.toISOString().slice(0, 10)),
]);

export const pickupResponseSchema = z.object({
  id: positiveId,
  ruleId: positiveId,
  streetId: positiveId,
  wasteType: wasteTypeSchema,
  collectedBy: collectedBySchema,
  originalDate: dateString,
  date: dateString,
  startTime: time,
  endTime: time,
  status: pickupStatusSchema,
  reason: z.string().nullable(),
  changed: z.boolean(),
  createdAt: z.date().transform((value) => value.toISOString()),
  updatedAt: z.date().transform((value) => value.toISOString()),
});

export type PickupResponse = z.infer<typeof pickupResponseSchema>;

export const pickupPageSchema = z.object({
  items: pickupResponseSchema.array(),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});

export type PickupPage = z.infer<typeof pickupPageSchema>;

export const fromSchema = z.iso
  .date('from must be a real date (YYYY-MM-DD)')
  .optional();

export const listPickupsSchema = z
  .object({
    from: date.optional(),
    to: date.optional(),
    status: pickupStatusSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'to must be on or after from',
    path: ['to'],
  });

export type ListPickupsQuery = z.infer<typeof listPickupsSchema>;

export const applyExceptionsSchema = z
  .object({
    pickupIds: z.array(positiveId).nonempty().max(100),
    action: z.enum(['MOVE', 'CANCEL']),
    newDate: date.optional(),
    reason: z
      .string()
      .trim()
      .min(1, 'reason is required')
      .max(1000, 'reason is too long'),
  })
  .strict()
  .refine((input) => input.action === 'CANCEL' || input.newDate !== undefined, {
    message: 'newDate is required when moving a pickup',
    path: ['newDate'],
  })
  .refine((input) => input.action === 'MOVE' || input.newDate === undefined, {
    message: 'newDate is only allowed when moving a pickup',
    path: ['newDate'],
  });

export type ApplyExceptionsInput = z.infer<typeof applyExceptionsSchema>;

export const updatePickupStatusSchema = z
  .object({
    status: z.enum(['COLLECTED', 'MISSED']),
  })
  .strict();

export type UpdatePickupStatusInput = z.infer<
  typeof updatePickupStatusSchema
>;
