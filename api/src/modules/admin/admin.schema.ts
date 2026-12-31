import { z } from 'zod';

const date = z.iso.date('Use a real date (YYYY-MM-DD)');
const positiveId = z.number().int().positive();

export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;

export const auditEntrySchema = z.object({
  id: positiveId,
  actorId: positiveId,
  actorEmail: z.string(),
  actorRole: z.enum(['OFFICIAL', 'COLLECTOR']),
  barangayId: positiveId,
  action: z.string(),
  entityType: z.string(),
  entityId: positiveId.nullable(),
  summary: z.string().nullable(),
  createdAt: z.date().transform((value) => value.toISOString()),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditPageSchema = z.object({
  items: auditEntrySchema.array(),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});

export type AuditPage = z.infer<typeof auditPageSchema>;

export const schedulePreviewQuerySchema = z
  .object({
    from: date,
    to: date,
  })
  .refine((q) => q.from <= q.to, {
    message: 'to must be on or after from',
    path: ['to'],
  });

export type SchedulePreviewQuery = z.infer<typeof schedulePreviewQuerySchema>;

export const schedulePreviewSchema = z.object({
  from: date,
  to: date,
  total: z.number().int().nonnegative(),
  byDate: z.array(
    z.object({
      date,
      count: z.number().int().nonnegative(),
    }),
  ),
});

export type SchedulePreview = z.infer<typeof schedulePreviewSchema>;

export const rangeExceptionsSchema = z
  .object({
    fromDate: date,
    toDate: date,
    action: z.enum(['MOVE', 'CANCEL']),
    shiftDays: z.number().int().min(1).max(31).optional(),
    reason: z
      .string()
      .trim()
      .min(1, 'reason is required')
      .max(1000, 'reason is too long'),
  })
  .strict()
  .refine((input) => input.fromDate <= input.toDate, {
    message: 'toDate must be on or after fromDate',
    path: ['toDate'],
  })
  .refine(
    (input) => input.action === 'CANCEL' || input.shiftDays !== undefined,
    {
      message: 'shiftDays is required when moving pickups',
      path: ['shiftDays'],
    },
  )
  .refine((input) => input.action === 'MOVE' || input.shiftDays === undefined, {
    message: 'shiftDays is only allowed when moving pickups',
    path: ['shiftDays'],
  });

export type RangeExceptionsInput = z.infer<typeof rangeExceptionsSchema>;

export const rangeExceptionsResultSchema = z.object({
  updated: z.number().int().nonnegative(),
  action: z.enum(['MOVE', 'CANCEL']),
  fromDate: date,
  toDate: date,
  shiftDays: z.number().int().positive().nullable(),
  reason: z.string(),
});

export type RangeExceptionsResult = z.infer<typeof rangeExceptionsResultSchema>;
